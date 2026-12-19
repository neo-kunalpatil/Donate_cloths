import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile as updateAuthProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from '../lib/firebase';
import { ADMIN_EMAIL } from '../lib/media';
import { DEMO_PERSONAS, initializeInventoryIfMissing } from '../services/seedService';
import type { ActorIdentity, PublicUserRole, UserProfile, UserRole } from '../types';

export type PreviewActorKey =
  | 'admin'
  | 'donorKunal'
  | 'volunteer1'
  | 'volunteer2'
  | 'shelterHope';

export interface CompleteProfileInput {
  fullName: string;
  phone: string;
  role: PublicUserRole;
  donorCategory?: string;
  organizationName?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  volunteerPreference?: string;
  transportation?: string;
  availability?: string;
  shelterName?: string;
  shelterCategory?: string;
  shelterAddress?: string;
  contactPerson?: string;
  beneficiaryCount?: number;
  additionalInfo?: string;
}

export interface EmailRegisterInput extends CompleteProfileInput {
  email: string;
  password: string;
}

export interface AdminRegisterInput {
  fullName: string;
  organizationName: string;
  email: string;
  phone: string;
  organizationAddress: string;
  city: string;
  password: string;
  invitationCodeHint?: string;
}

export interface AuthActionError extends Error {
  code?: string;
  isPasswordLoginDisabled?: boolean;
}

export interface SignInEmailResult {
  profile: UserProfile;
  roleMismatch: boolean;
}

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  needsProfileSetup: boolean;
  pendingRole: PublicUserRole | null;
  setPendingRole: (role: PublicUserRole | null) => void;
  isRealAdmin: boolean;
  previewActorKey: PreviewActorKey;
  setPreviewActorKey: (key: PreviewActorKey) => void;
  activeActor: ActorIdentity | null;
  signInWithGoogle: (intendedRole?: UserRole) => Promise<UserProfile | 'NEEDS_SETUP'>;
  signInWithEmail: (
    email: string,
    password: string,
    expectedRole?: UserRole
  ) => Promise<SignInEmailResult>;
  registerWithEmail: (input: EmailRegisterInput) => Promise<void>;
  registerAdminRequest: (input: AdminRegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  completeProfileSetup: (input: CompleteProfileInput) => Promise<void>;
  updateOwnProfile: (input: {
    fullName: string;
    phone: string;
    shelterName?: string;
    shelterAddress?: string;
    city?: string;
    state?: string;
    pinCode?: string;
    organizationName?: string;
    contactPerson?: string;
    manualUnavailable?: boolean;
  }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function makeAuthError(err: unknown): AuthActionError {
  const code = (err as { code?: string })?.code || '';
  const rawMessage = err instanceof Error ? err.message : '';
  const passwordDisabled =
    code === 'auth/operation-not-allowed' ||
    code === 'auth/configuration-not-found' ||
    code === 'auth/admin-restricted-operation' ||
    rawMessage.includes('PASSWORD_LOGIN_DISABLED') ||
    rawMessage.includes('OPERATION_NOT_ALLOWED');

  let message = 'Authentication failed. Please try again.';
  if (passwordDisabled) {
    message = `Email/Password sign-in is disabled in Firebase Console for project "${firebaseConfig.projectId}". Enable it under Authentication → Sign-in method → Email/Password, or use Continue with Google.`;
  } else {
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        message = 'Invalid email address or password. Please check your credentials and try again.';
        break;
      case 'auth/email-already-in-use':
        message = 'An account with this email already exists. Please switch to Login.';
        break;
      case 'auth/account-exists-with-different-credential':
        message =
          'This email is already registered with a different sign-in method. Please sign in with the original method (e.g. Google or Email/Password).';
        break;
      case 'auth/weak-password':
        message = 'Please choose a stronger password (at least 6 characters).';
        break;
      case 'auth/invalid-email':
        message = 'Please enter a valid email address.';
        break;
      case 'auth/user-disabled':
        message = 'This account has been disabled. Please contact the NGO administrator.';
        break;
      case 'auth/popup-closed-by-user':
        message = 'Google sign-in popup was closed before finishing. Click again to retry.';
        break;
      case 'auth/cancelled-popup-request':
        message = 'Previous Google sign-in popup was cancelled. Please try again.';
        break;
      case 'auth/popup-blocked':
        message = 'Your browser blocked the Google sign-in popup. Please allow popups and retry.';
        break;
      case 'auth/network-request-failed':
        message = 'Network connection error. Please check your internet and try again.';
        break;
      case 'auth/too-many-requests':
        message = 'Too many failed attempts. Please wait a minute and try again.';
        break;
      default:
        message = rawMessage || 'Authentication failed. Please try again.';
        break;
    }
  }

  const out = new Error(message) as AuthActionError;
  out.code = code;
  out.isPasswordLoginDisabled = passwordDisabled;
  return out;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [needsProfileSetup, setNeedsProfileSetup] = useState(false);
  const [pendingRole, setPendingRole] = useState<PublicUserRole | null>(null);
  const [previewActorKey, setPreviewActorKey] = useState<PreviewActorKey>('admin');

  // Prevents onAuthStateChanged from flashing /setup-profile while registerWithEmail
  // atomically writes Firestore profile + signs out for redirect-to-login.
  const suppressAutoProfileRef = useRef(false);

  const isRealAdmin = Boolean(
    firebaseUser &&
      firebaseUser.emailVerified &&
      (firebaseUser.email === ADMIN_EMAIL || profile?.role === 'ngo_admin')
  );

  const loadOrBootstrapProfile = useCallback(async (user: User): Promise<UserProfile | null> => {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data() as UserProfile;
      if (!data.isActive) {
        await signOut(auth);
        throw new Error('This account has been deactivated. Please contact the NGO administrator.');
      }
      setProfile(data);
      setNeedsProfileSetup(false);
      if (data.role === 'ngo_admin' && user.emailVerified) {
        void initializeInventoryIfMissing().catch(() => undefined);
      }
      return data;
    }

    if (user.email === ADMIN_EMAIL && user.emailVerified) {
      const adminDoc = {
        uid: user.uid,
        fullName: user.displayName || 'Admin',
        email: user.email,
        phone: '',
        role: 'ngo_admin' as const,
        shelterName: '',
        shelterAddress: '',
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, adminDoc);
      const created = await getDoc(userRef);
      const data = created.data() as UserProfile;
      setProfile(data);
      setNeedsProfileSetup(false);
      void initializeInventoryIfMissing().catch(() => undefined);
      return data;
    }

    setProfile(null);
    setNeedsProfileSetup(true);
    return null;
  }, []);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (suppressAutoProfileRef.current) {
        return;
      }
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setNeedsProfileSetup(false);
        setPreviewActorKey('admin');
        setAuthReady(true);
        return;
      }

      try {
        await loadOrBootstrapProfile(user);
      } catch (err) {
        console.error('Failed loading user profile:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, [loadOrBootstrapProfile]);

  const signInWithGoogle = useCallback(
    async (intendedRole?: UserRole): Promise<UserProfile | 'NEEDS_SETUP'> => {
      try {
        const cred = await signInWithPopup(auth, googleProvider);
        const user = cred.user;
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);

        if (intendedRole === 'ngo_admin') {
          const existingRole = snap.exists() ? (snap.data() as UserProfile).role : null;
          const isAuthorizedAdmin =
            user.emailVerified &&
            (user.email === ADMIN_EMAIL || existingRole === 'ngo_admin');
          if (!isAuthorizedAdmin) {
            await signOut(auth);
            setProfile(null);
            setNeedsProfileSetup(false);
            throw new Error(
              'Unauthorized admin access. This Google account does not have NGO Admin permissions.'
            );
          }
        }

        const loaded = await loadOrBootstrapProfile(user);
        if (!loaded) {
          if (intendedRole && intendedRole !== 'ngo_admin') {
            setPendingRole(intendedRole);
          }
          return 'NEEDS_SETUP';
        }
        return loaded;
      } catch (err) {
        throw makeAuthError(err);
      }
    },
    [loadOrBootstrapProfile]
  );

  const signInWithEmail = useCallback(
    async (
      email: string,
      password: string,
      expectedRole?: UserRole
    ): Promise<SignInEmailResult> => {
      suppressAutoProfileRef.current = true;
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
        const user = cred.user;
        const loaded = await loadOrBootstrapProfile(user);

        if (!loaded) {
          let pendingErrorMessage =
            'No profile record found for this account. Please register or contact the NGO administrator.';
          if (expectedRole === 'ngo_admin') {
            try {
              const reqSnap = await getDoc(doc(db, 'admin_requests', user.uid));
              if (reqSnap.exists()) {
                const status = (reqSnap.data() as { status?: string }).status;
                if (status === 'PENDING') {
                  pendingErrorMessage =
                    'Your admin account request is pending approval by an authorized administrator.';
                } else if (status === 'REJECTED') {
                  pendingErrorMessage =
                    'Your admin account request was declined by an administrator.';
                }
              }
            } catch {
              // Fall back to generic message if request doc cannot be read
            }
          }
          await signOut(auth);
          setFirebaseUser(null);
          setProfile(null);
          setNeedsProfileSetup(false);
          throw new Error(pendingErrorMessage);
        }

        if (expectedRole === 'ngo_admin' && loaded.role !== 'ngo_admin') {
          await signOut(auth);
          setFirebaseUser(null);
          setProfile(null);
          setNeedsProfileSetup(false);
          throw new Error(
            'Unauthorized admin access. This account is not an NGO Admin.'
          );
        }

        setFirebaseUser(user);
        setAuthReady(true);

        const roleMismatch = Boolean(
          expectedRole && expectedRole !== 'ngo_admin' && loaded.role !== expectedRole
        );

        return { profile: loaded, roleMismatch };
      } catch (err) {
        throw makeAuthError(err);
      } finally {
        suppressAutoProfileRef.current = false;
      }
    },
    [loadOrBootstrapProfile]
  );

  const registerWithEmail = useCallback(async (input: EmailRegisterInput): Promise<void> => {
    if (input.role !== 'donor' && input.role !== 'volunteer' && input.role !== 'shelter') {
      throw new Error('Public registration is only available for Donor, Volunteer, and Shelter roles.');
    }

    suppressAutoProfileRef.current = true;
    let createdUser: User | null = null;

    try {
      const normalizedEmail = input.email.trim().toLowerCase();
      const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, input.password);
      createdUser = cred.user;

      await updateAuthProfile(createdUser, {
        displayName: input.fullName.trim(),
      }).catch(() => undefined);

      const userDoc: Record<string, unknown> = {
        uid: createdUser.uid,
        fullName: input.fullName.trim(),
        email: (createdUser.email || normalizedEmail).toLowerCase(),
        phone: input.phone.trim(),
        role: input.role,
        shelterName: input.role === 'shelter' ? (input.shelterName || '').trim() : '',
        shelterAddress: input.role === 'shelter' ? (input.shelterAddress || '').trim() : '',
        isActive: true,
        donorCategory: input.donorCategory || '',
        organizationName: (input.organizationName || '').trim(),
        city: (input.city || '').trim(),
        state: (input.state || '').trim(),
        pinCode: (input.pinCode || '').trim(),
        volunteerPreference: input.volunteerPreference || '',
        transportation: input.transportation || '',
        availability: input.availability || '',
        shelterCategory: input.shelterCategory || '',
        contactPerson: (input.contactPerson || '').trim(),
        beneficiaryCount: input.beneficiaryCount ?? 0,
        additionalInfo: (input.additionalInfo || '').trim(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const userRef = doc(db, 'users', createdUser.uid);
      await setDoc(userRef, userDoc);

      // Cleanly sign out so user is redirected to Login page with their newly created account
      await signOut(auth);
      setFirebaseUser(null);
      setProfile(null);
      setNeedsProfileSetup(false);
    } catch (err) {
      // Roll back the orphaned Firebase Auth account if Firestore profile creation failed
      if (createdUser) {
        await deleteUser(createdUser).catch(async () => {
          await signOut(auth).catch(() => undefined);
        });
        setFirebaseUser(null);
        setProfile(null);
        setNeedsProfileSetup(false);
      }
      throw makeAuthError(err);
    } finally {
      suppressAutoProfileRef.current = false;
    }
  }, []);

  const registerAdminRequest = useCallback(async (input: AdminRegisterInput): Promise<void> => {
    suppressAutoProfileRef.current = true;
    let createdUser: User | null = null;

    try {
      const normalizedEmail = input.email.trim().toLowerCase();
      const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, input.password);
      createdUser = cred.user;

      await updateAuthProfile(createdUser, {
        displayName: input.fullName.trim(),
      }).catch(() => undefined);

      const reqRef = doc(db, 'admin_requests', createdUser.uid);
      await setDoc(reqRef, {
        requestId: createdUser.uid,
        uid: createdUser.uid,
        fullName: input.fullName.trim(),
        organizationName: input.organizationName.trim(),
        email: (createdUser.email || normalizedEmail).toLowerCase(),
        phone: input.phone.trim(),
        organizationAddress: input.organizationAddress.trim(),
        city: input.city.trim(),
        invitationCodeHint: (input.invitationCodeHint || '').trim().slice(0, 64),
        status: 'PENDING',
        reviewNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Sign out cleanly; admin access is strictly granted only after an existing verified admin approves.
      await signOut(auth);
      setFirebaseUser(null);
      setProfile(null);
      setNeedsProfileSetup(false);
    } catch (err) {
      if (createdUser) {
        await deleteUser(createdUser).catch(async () => {
          await signOut(auth).catch(() => undefined);
        });
        setFirebaseUser(null);
        setProfile(null);
        setNeedsProfileSetup(false);
      }
      throw makeAuthError(err);
    } finally {
      suppressAutoProfileRef.current = false;
    }
  }, []);

  const logout = useCallback(async () => {
    setPreviewActorKey('admin');
    setPendingRole(null);
    setProfile(null);
    setNeedsProfileSetup(false);
    await signOut(auth);
    setFirebaseUser(null);
  }, []);

  const completeProfileSetup = useCallback(
    async (input: CompleteProfileInput) => {
      if (!firebaseUser || !firebaseUser.email) {
        throw new Error('Please sign in first.');
      }
      const userRef = doc(db, 'users', firebaseUser.uid);
      try {
        await setDoc(userRef, {
          uid: firebaseUser.uid,
          fullName: input.fullName.trim(),
          email: firebaseUser.email.toLowerCase(),
          phone: input.phone.trim(),
          role: input.role,
          shelterName: input.role === 'shelter' ? (input.shelterName || '').trim() : '',
          shelterAddress: input.role === 'shelter' ? (input.shelterAddress || '').trim() : '',
          isActive: true,
          donorCategory: input.donorCategory || '',
          organizationName: (input.organizationName || '').trim(),
          city: (input.city || '').trim(),
          state: (input.state || '').trim(),
          pinCode: (input.pinCode || '').trim(),
          volunteerPreference: input.volunteerPreference || '',
          transportation: input.transportation || '',
          availability: input.availability || '',
          shelterCategory: input.shelterCategory || '',
          contactPerson: (input.contactPerson || '').trim(),
          beneficiaryCount: input.beneficiaryCount ?? 0,
          additionalInfo: (input.additionalInfo || '').trim(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const fresh = await getDoc(userRef);
        setProfile(fresh.data() as UserProfile);
        setNeedsProfileSetup(false);
        setPendingRole(null);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${firebaseUser.uid}`);
      }
    },
    [firebaseUser]
  );

  const updateOwnProfile = useCallback(
    async (input: {
      fullName: string;
      phone: string;
      shelterName?: string;
      shelterAddress?: string;
      city?: string;
      state?: string;
      pinCode?: string;
      organizationName?: string;
      contactPerson?: string;
      manualUnavailable?: boolean;
    }) => {
      if (!firebaseUser || !profile) throw new Error('Not signed in.');
      const userRef = doc(db, 'users', firebaseUser.uid);
      try {
        const payload: Record<string, unknown> = {
          fullName: input.fullName.trim(),
          phone: input.phone.trim(),
          shelterName: profile.role === 'shelter' ? (input.shelterName || '').trim() : '',
          shelterAddress: profile.role === 'shelter' ? (input.shelterAddress || '').trim() : '',
          city: (input.city ?? profile.city ?? '').trim(),
          state: (input.state ?? profile.state ?? '').trim(),
          pinCode: (input.pinCode ?? profile.pinCode ?? '').trim(),
          organizationName: (input.organizationName ?? profile.organizationName ?? '').trim(),
          contactPerson: (input.contactPerson ?? profile.contactPerson ?? '').trim(),
          updatedAt: serverTimestamp(),
        };
        if (typeof input.manualUnavailable === 'boolean') {
          payload.manualUnavailable = input.manualUnavailable;
        }
        await updateDoc(userRef, payload);
        const fresh = await getDoc(userRef);
        setProfile(fresh.data() as UserProfile);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
      }
    },
    [firebaseUser, profile]
  );

  const activeActor = useMemo<ActorIdentity | null>(() => {
    if (!profile) return null;
    if (isRealAdmin && previewActorKey !== 'admin') {
      const persona = DEMO_PERSONAS[previewActorKey];
      return {
        uid: persona.uid,
        fullName: persona.fullName,
        role: persona.role,
        phone: persona.phone,
        shelterName: persona.shelterName || undefined,
        shelterAddress: persona.shelterAddress || undefined,
        isPreviewActor: true,
      };
    }
    return {
      uid: profile.uid,
      fullName: profile.fullName,
      role: profile.role,
      phone: profile.phone,
      city: profile.city,
      shelterName: profile.shelterName || undefined,
      shelterAddress: profile.shelterAddress || undefined,
      contactPerson: profile.contactPerson || undefined,
      isPreviewActor: false,
    };
  }, [profile, isRealAdmin, previewActorKey]);

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseUser,
      profile,
      authReady,
      needsProfileSetup,
      pendingRole,
      setPendingRole,
      isRealAdmin,
      previewActorKey,
      setPreviewActorKey,
      activeActor,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      registerAdminRequest,
      logout,
      completeProfileSetup,
      updateOwnProfile,
    }),
    [
      firebaseUser,
      profile,
      authReady,
      needsProfileSetup,
      pendingRole,
      isRealAdmin,
      previewActorKey,
      activeActor,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      registerAdminRequest,
      logout,
      completeProfileSetup,
      updateOwnProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
