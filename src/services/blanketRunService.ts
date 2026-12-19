import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { DEFAULT_WAREHOUSE_ADDRESS, DEFAULT_WAREHOUSE_AREA } from '../lib/media';
import { extractArea, makeId } from '../lib/format';
import { generateCertificateForDonation } from './certificateApi';
import type {
  ActorIdentity,
  ActivityLog,
  AdminRegistrationRequest,
  Distribution,
  Donation,
  InventoryItem,
  InventoryTransaction,
  ItemCondition,
  ItemType,
  NotificationItem,
  PlatformStats,
  ShelterRequest,
  UrgencyLevel,
  UserProfile,
  VolunteerAvailabilityStatus,
  VolunteerSummary,
  VolunteerTask,
} from '../types';

export const ADMIN_NOTIFICATION_TARGET = 'NGO_ADMIN';

export const VOLUNTEER_ACTIVE_STATUSES = [
  'ASSIGNED',
  'ACCEPTED',
  'IN_PROGRESS',
  'PICKED_UP',
] as const;

export function availableStock(item: InventoryItem | undefined | null): number {
  if (!item) return 0;
  return Math.max(0, item.warehouseQuantity - item.reservedQuantity);
}

// ==================== VOLUNTEER AVAILABILITY ====================
export function computeVolunteerDirectory(
  volunteers: UserProfile[],
  tasks: VolunteerTask[]
): VolunteerSummary[] {
  return volunteers
    .filter((v) => v.role === 'volunteer')
    .map((profile) => {
      const myTasks = tasks.filter((t) => t.volunteerId === profile.uid);
      const activeTask = myTasks.find((t) =>
        (VOLUNTEER_ACTIVE_STATUSES as readonly string[]).includes(t.status)
      );
      const completedTaskCount = myTasks.filter((t) =>
        t.status === 'COMPLETED' || t.status === 'DELIVERED'
      ).length;

      let status: VolunteerAvailabilityStatus = 'Available';
      if (!profile.isActive || profile.manualUnavailable) {
        status = 'Unavailable';
      } else if (activeTask) {
        status = activeTask.status === 'ASSIGNED' ? 'Assigned' : 'Busy';
      }

      return {
        profile,
        status,
        activeTaskId: activeTask?.taskId ?? '',
        activeTaskType: (activeTask?.taskType ?? '') as VolunteerSummary['activeTaskType'],
        completedTaskCount,
        serviceArea: profile.city || profile.availability || '',
      };
    })
    .sort((a, b) => {
      const rank: Record<VolunteerAvailabilityStatus, number> = {
        Available: 0,
        Assigned: 1,
        Busy: 2,
        Unavailable: 3,
      };
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
      return a.profile.fullName.localeCompare(b.profile.fullName);
    });
}

async function getActiveTaskForVolunteer(
  volunteerId: string,
  excludeTaskId?: string
): Promise<VolunteerTask | null> {
  const q = query(
    collection(db, 'volunteer_tasks'),
    where('volunteerId', '==', volunteerId),
    limit(40)
  );
  const snap = await getDocs(q);
  for (const d of snap.docs) {
    const t = d.data() as VolunteerTask;
    if (excludeTaskId && t.taskId === excludeTaskId) continue;
    if ((VOLUNTEER_ACTIVE_STATUSES as readonly string[]).includes(t.status)) {
      return t;
    }
  }
  return null;
}

// ==================== INTERNAL HELPERS ====================
function buildLog(
  actor: ActorIdentity,
  action: string,
  entityType: string,
  entityId: string,
  description: string
) {
  const logId = makeId('log');
  return {
    logId,
    data: {
      logId,
      userId: actor.uid,
      userName: actor.fullName,
      userRole: actor.role,
      action,
      entityType,
      entityId,
      description: description.slice(0, 350),
      createdAt: serverTimestamp(),
    },
  };
}

function buildNotification(
  userId: string,
  title: string,
  message: string,
  notificationType: string,
  referenceId: string
) {
  const notificationId = makeId('ntf');
  return {
    notificationId,
    data: {
      notificationId,
      userId,
      title: title.slice(0, 120),
      message: message.slice(0, 350),
      notificationType,
      referenceId,
      isRead: false,
      createdAt: serverTimestamp(),
    },
  };
}

// ==================== PUBLIC STATS ====================
export async function fetchPlatformStats(): Promise<PlatformStats | null> {
  try {
    const snap = await getDoc(doc(db, 'platform_stats', 'summary'));
    if (!snap.exists()) return null;
    return snap.data() as PlatformStats;
  } catch {
    return null;
  }
}

export async function refreshPlatformStats(): Promise<void> {
  try {
    const [invSnap, donSnap, distSnap] = await Promise.all([
      getDocs(query(collection(db, 'inventory'), limit(10))),
      getDocs(query(collection(db, 'donations'), limit(500))),
      getDocs(query(collection(db, 'distributions'), limit(500))),
    ]);
    let available = 0;
    let distributed = 0;
    invSnap.forEach((d) => {
      const item = d.data() as InventoryItem;
      available += Math.max(0, item.warehouseQuantity - item.reservedQuantity);
      distributed += item.distributedQuantity;
    });
    let completedDeliveries = 0;
    const shelterIds = new Set<string>();
    distSnap.forEach((d) => {
      const dist = d.data() as Distribution;
      if (dist.status === 'COMPLETED') {
        completedDeliveries += 1;
        shelterIds.add(dist.shelterId);
      }
    });
    let blanketsDonated = 0;
    let jacketsDonated = 0;
    donSnap.forEach((d) => {
      const don = d.data() as Donation;
      if (don.status !== 'REJECTED' && don.status !== 'CANCELLED') {
        const count = don.collectedQuantity > 0 ? don.collectedQuantity : don.submittedQuantity;
        if (don.itemType === 'BLANKET') blanketsDonated += count;
        if (don.itemType === 'JACKET') jacketsDonated += count;
      }
    });
    await setDoc(doc(db, 'platform_stats', 'summary'), {
      totalDonations: donSnap.size,
      availableStock: available,
      distributedItems: distributed,
      completedDeliveries,
      blanketsDonated,
      jacketsDonated,
      sheltersSupported: shelterIds.size,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Best-effort aggregate sync for admin sessions
  }
}

// ==================== READ QUERIES ====================
export async function listInventory(): Promise<InventoryItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'inventory'), limit(10)));
    return snap.docs.map((d) => d.data() as InventoryItem);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'inventory');
  }
}

export async function listInventoryTransactions(): Promise<InventoryTransaction[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'inventory_transactions'), orderBy('createdAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => d.data() as InventoryTransaction);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'inventory_transactions');
  }
}

export async function listDonations(actor: ActorIdentity): Promise<Donation[]> {
  try {
    const q =
      actor.role === 'ngo_admin'
        ? query(collection(db, 'donations'), orderBy('createdAt', 'desc'), limit(100))
        : query(collection(db, 'donations'), where('donorId', '==', actor.uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Donation)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'donations');
  }
}

export async function listRequests(actor: ActorIdentity): Promise<ShelterRequest[]> {
  try {
    const q =
      actor.role === 'ngo_admin'
        ? query(collection(db, 'shelter_requests'), orderBy('createdAt', 'desc'), limit(100))
        : query(collection(db, 'shelter_requests'), where('shelterId', '==', actor.uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as ShelterRequest)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'shelter_requests');
  }
}

export async function listAllTasks(): Promise<VolunteerTask[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'volunteer_tasks'), orderBy('createdAt', 'desc'), limit(150))
    );
    return snap.docs.map((d) => d.data() as VolunteerTask);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'volunteer_tasks');
  }
}

export async function listAvailableTasks(): Promise<VolunteerTask[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'volunteer_tasks'), where('status', '==', 'AVAILABLE'), limit(60))
    );
    return snap.docs
      .map((d) => d.data() as VolunteerTask)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'volunteer_tasks');
  }
}

export async function listMyTasks(volunteerId: string): Promise<VolunteerTask[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'volunteer_tasks'), where('volunteerId', '==', volunteerId), limit(80))
    );
    return snap.docs
      .map((d) => d.data() as VolunteerTask)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'volunteer_tasks');
  }
}

export async function listDistributions(actor: ActorIdentity): Promise<Distribution[]> {
  try {
    const q =
      actor.role === 'ngo_admin'
        ? query(collection(db, 'distributions'), orderBy('createdAt', 'desc'), limit(100))
        : query(collection(db, 'distributions'), where('shelterId', '==', actor.uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Distribution)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'distributions');
  }
}

export async function listNotifications(
  userId: string,
  role?: string
): Promise<NotificationItem[]> {
  try {
    const q =
      role === 'ngo_admin'
        ? query(
            collection(db, 'notifications'),
            where('userId', 'in', [userId, ADMIN_NOTIFICATION_TARGET]),
            limit(60)
          )
        : query(
            collection(db, 'notifications'),
            where('userId', '==', userId),
            limit(60)
          );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as NotificationItem)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }
}

export async function listActivityLogs(): Promise<ActivityLog[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'activity_logs'), orderBy('createdAt', 'desc'), limit(50))
    );
    return snap.docs.map((d) => d.data() as ActivityLog);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'activity_logs');
  }
}

export async function listVolunteers(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'users'), where('role', '==', 'volunteer'), limit(80))
    );
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function listAdminRequests(): Promise<AdminRegistrationRequest[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'admin_requests'), orderBy('createdAt', 'desc'), limit(50))
    );
    return snap.docs.map((d) => d.data() as AdminRegistrationRequest);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin_requests');
  }
}

// ==================== REAL-TIME SUBSCRIPTIONS ====================
export function subscribeInventory(
  onData: (items: InventoryItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'inventory'), limit(10));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as InventoryItem)),
    (err) => onError?.(err)
  );
}

export function subscribeInventoryTransactions(
  onData: (items: InventoryTransaction[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'inventory_transactions'),
    orderBy('createdAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as InventoryTransaction)),
    (err) => onError?.(err)
  );
}

export function subscribeDonations(
  actor: ActorIdentity,
  onData: (items: Donation[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q =
    actor.role === 'ngo_admin'
      ? query(collection(db, 'donations'), orderBy('createdAt', 'desc'), limit(100))
      : query(collection(db, 'donations'), where('donorId', '==', actor.uid), limit(100));
  return onSnapshot(
    q,
    (snap) =>
      onData(
        snap.docs
          .map((d) => d.data() as Donation)
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0))
      ),
    (err) => onError?.(err)
  );
}

export function subscribeRequests(
  actor: ActorIdentity,
  onData: (items: ShelterRequest[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q =
    actor.role === 'ngo_admin'
      ? query(collection(db, 'shelter_requests'), orderBy('createdAt', 'desc'), limit(100))
      : query(collection(db, 'shelter_requests'), where('shelterId', '==', actor.uid), limit(100));
  return onSnapshot(
    q,
    (snap) =>
      onData(
        snap.docs
          .map((d) => d.data() as ShelterRequest)
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0))
      ),
    (err) => onError?.(err)
  );
}

export function subscribeAllTasks(
  onData: (items: VolunteerTask[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'volunteer_tasks'), orderBy('createdAt', 'desc'), limit(150));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as VolunteerTask)),
    (err) => onError?.(err)
  );
}

export function subscribeAvailableTasks(
  onData: (items: VolunteerTask[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'volunteer_tasks'), where('status', '==', 'AVAILABLE'), limit(60));
  return onSnapshot(
    q,
    (snap) =>
      onData(
        snap.docs
          .map((d) => d.data() as VolunteerTask)
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0))
      ),
    (err) => onError?.(err)
  );
}

export function subscribeMyTasks(
  volunteerId: string,
  onData: (items: VolunteerTask[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'volunteer_tasks'),
    where('volunteerId', '==', volunteerId),
    limit(80)
  );
  return onSnapshot(
    q,
    (snap) =>
      onData(
        snap.docs
          .map((d) => d.data() as VolunteerTask)
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0))
      ),
    (err) => onError?.(err)
  );
}

export function subscribeDistributions(
  actor: ActorIdentity,
  onData: (items: Distribution[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q =
    actor.role === 'ngo_admin'
      ? query(collection(db, 'distributions'), orderBy('createdAt', 'desc'), limit(100))
      : query(collection(db, 'distributions'), where('shelterId', '==', actor.uid), limit(100));
  return onSnapshot(
    q,
    (snap) =>
      onData(
        snap.docs
          .map((d) => d.data() as Distribution)
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0))
      ),
    (err) => onError?.(err)
  );
}

export function subscribeNotifications(
  actor: ActorIdentity,
  onData: (items: NotificationItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q =
    actor.role === 'ngo_admin'
      ? query(
          collection(db, 'notifications'),
          where('userId', 'in', [actor.uid, ADMIN_NOTIFICATION_TARGET]),
          limit(60)
        )
      : query(collection(db, 'notifications'), where('userId', '==', actor.uid), limit(60));
  return onSnapshot(
    q,
    (snap) =>
      onData(
        snap.docs
          .map((d) => d.data() as NotificationItem)
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0))
      ),
    (err) => onError?.(err)
  );
}

export function subscribeActivityLogs(
  onData: (items: ActivityLog[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'activity_logs'), orderBy('createdAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as ActivityLog)),
    (err) => onError?.(err)
  );
}

export function subscribeVolunteers(
  onData: (items: UserProfile[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'users'), where('role', '==', 'volunteer'), limit(80));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as UserProfile)),
    (err) => onError?.(err)
  );
}

export function subscribeAdminRequests(
  onData: (items: AdminRegistrationRequest[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'admin_requests'), orderBy('createdAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => d.data() as AdminRegistrationRequest)),
    (err) => onError?.(err)
  );
}

// ==================== NOTIFICATIONS ====================
export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function markAllNotificationsRead(userId: string, role?: string): Promise<void> {
  try {
    const q =
      role === 'ngo_admin'
        ? query(
            collection(db, 'notifications'),
            where('userId', 'in', [userId, ADMIN_NOTIFICATION_TARGET]),
            limit(100)
          )
        : query(
            collection(db, 'notifications'),
            where('userId', '==', userId),
            limit(100)
          );
    const snap = await getDocs(q);
    const unread = snap.docs.filter((d) => d.data().isRead === false);
    if (unread.length === 0) return;
    const batch = writeBatch(db);
    unread.forEach((d) => {
      batch.update(d.ref, { isRead: true });
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}

// ==================== DONATION WORKFLOW ====================
export interface CreateDonationInput {
  itemType: ItemType;
  submittedQuantity: number;
  condition: ItemCondition;
  pickupAddress: string;
  contactPhone: string;
  preferredPickupDate?: string;
  notes?: string;
  blanketType?: string;
  jacketSize?: string;
  contactPersonName?: string;
  houseNumber?: string;
  streetArea?: string;
  landmark?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  preferredPickupTime?: string;
  pickupInstructions?: string;
  cleanConfirmed?: boolean;
}

export async function createDonation(
  actor: ActorIdentity,
  input: CreateDonationInput
): Promise<string> {
  const donationId = makeId('don');
  const pickupArea = input.city?.trim() || extractArea(input.pickupAddress);

  const batch = writeBatch(db);
  batch.set(doc(db, 'donations', donationId), {
    donationId,
    donorId: actor.uid,
    donorName: actor.fullName,
    itemType: input.itemType,
    submittedQuantity: Math.floor(input.submittedQuantity),
    collectedQuantity: 0,
    condition: input.condition,
    pickupArea,
    pickupAddress: input.pickupAddress.trim(),
    contactPhone: input.contactPhone.trim(),
    preferredPickupDate: input.preferredPickupDate?.trim() || '',
    notes: input.notes?.trim() || '',
    blanketType: input.blanketType?.trim() || '',
    jacketSize: input.jacketSize?.trim() || '',
    contactPersonName: input.contactPersonName?.trim() || actor.fullName,
    houseNumber: input.houseNumber?.trim() || '',
    streetArea: input.streetArea?.trim() || '',
    landmark: input.landmark?.trim() || '',
    city: input.city?.trim() || '',
    state: input.state?.trim() || '',
    pinCode: input.pinCode?.trim() || '',
    preferredPickupTime: input.preferredPickupTime?.trim() || '',
    pickupInstructions: input.pickupInstructions?.trim() || '',
    cleanConfirmed: Boolean(input.cleanConfirmed),
    status: 'PENDING',
    rejectionReason: '',
    assignedVolunteerId: '',
    assignedVolunteerName: '',
    taskId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const log = buildLog(
    actor,
    'DONATION_SUBMITTED',
    'donation',
    donationId,
    `${actor.fullName} submitted ${input.submittedQuantity} ${input.itemType.toLowerCase()}(s) for pickup.`
  );
  batch.set(doc(db, 'activity_logs', log.logId), log.data);

  const ntf = buildNotification(
    ADMIN_NOTIFICATION_TARGET,
    'New Donation Submitted',
    `${actor.fullName} donated ${input.submittedQuantity} ${input.itemType.toLowerCase()}(s). Review and approve.`,
    'DONATION_PENDING',
    donationId
  );
  batch.set(doc(db, 'notifications', ntf.notificationId), ntf.data);

  try {
    await batch.commit();
    return donationId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `donations/${donationId}`);
  }
}

export async function cancelDonation(actor: ActorIdentity, donationId: string): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const donRef = doc(db, 'donations', donationId);
      const donSnap = await tx.get(donRef);
      if (!donSnap.exists()) throw new Error('Donation not found.');
      const donation = donSnap.data() as Donation;

      if (actor.role !== 'ngo_admin' && donation.donorId !== actor.uid) {
        throw new Error('You do not have permission to cancel this donation.');
      }
      if (['PICKED_UP', 'COLLECTED', 'REJECTED', 'CANCELLED'].includes(donation.status)) {
        throw new Error(`Cannot cancel a donation in ${donation.status} status.`);
      }
      if (actor.role !== 'ngo_admin' && donation.status !== 'PENDING') {
        throw new Error('Only pending donations can be cancelled by donors.');
      }

      if (donation.taskId) {
        const taskRef = doc(db, 'volunteer_tasks', donation.taskId);
        const taskSnap = await tx.get(taskRef);
        if (taskSnap.exists()) {
          const t = taskSnap.data() as VolunteerTask;
          if (!['COMPLETED', 'CANCELLED', 'FAILED', 'PICKED_UP'].includes(t.status)) {
            tx.update(taskRef, {
              status: 'CANCELLED',
              issueReason: 'Parent donation was cancelled.',
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      tx.update(donRef, {
        status: 'CANCELLED',
        updatedAt: serverTimestamp(),
      });

      const log = buildLog(
        actor,
        'DONATION_CANCELLED',
        'donation',
        donationId,
        `${actor.fullName} cancelled donation ${donationId}.`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `donations/${donationId}`);
  }
}

export async function approveDonation(admin: ActorIdentity, donationId: string): Promise<string> {
  const taskId = `tsk_pkp_${donationId}`;
  try {
    await runTransaction(db, async (tx) => {
      const donRef = doc(db, 'donations', donationId);
      const donSnap = await tx.get(donRef);
      if (!donSnap.exists()) throw new Error('Donation not found.');
      const donation = donSnap.data() as Donation;

      if (donation.status !== 'PENDING') {
        throw new Error(`Donation is already ${donation.status}. Cannot approve twice.`);
      }
      if (donation.taskId) {
        throw new Error('A pickup task already exists for this donation.');
      }

      // Leave exact address/phone BLANK on AVAILABLE task to protect donor privacy until claimed/assigned
      tx.set(doc(db, 'volunteer_tasks', taskId), {
        taskId,
        taskType: 'PICKUP',
        volunteerId: '',
        volunteerName: '',
        donationId,
        shelterRequestId: '',
        distributionId: '',
        itemType: donation.itemType,
        assignedQuantity: donation.submittedQuantity,
        actualQuantity: 0,
        pickupArea: donation.pickupArea,
        destinationArea: DEFAULT_WAREHOUSE_AREA,
        pickupAddress: '',
        destinationAddress: '',
        contactPhone: '',
        counterpartyName: donation.donorName,
        status: 'AVAILABLE',
        issueReason: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(donRef, {
        status: 'APPROVED',
        taskId,
        rejectionReason: '',
        updatedAt: serverTimestamp(),
      });

      const log = buildLog(
        admin,
        'DONATION_APPROVED',
        'donation',
        donationId,
        `Approved ${donation.submittedQuantity} ${donation.itemType.toLowerCase()}(s) from ${donation.donorName}. Pickup task created.`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);

      const ntf = buildNotification(
        donation.donorId,
        'Donation Approved',
        `Your donation of ${donation.submittedQuantity} ${donation.itemType.toLowerCase()}(s) was approved and queued for volunteer pickup.`,
        'DONATION_APPROVED',
        donationId
      );
      tx.set(doc(db, 'notifications', ntf.notificationId), ntf.data);
    });
    await refreshPlatformStats();
    return taskId;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `donations/${donationId}`);
  }
}

export async function rejectDonation(
  admin: ActorIdentity,
  donationId: string,
  reason: string
): Promise<void> {
  if (!reason.trim()) throw new Error('Rejection reason is required.');
  try {
    await runTransaction(db, async (tx) => {
      const donRef = doc(db, 'donations', donationId);
      const donSnap = await tx.get(donRef);
      if (!donSnap.exists()) throw new Error('Donation not found.');
      const donation = donSnap.data() as Donation;

      if (donation.status !== 'PENDING') {
        throw new Error(`Cannot reject donation in ${donation.status} status.`);
      }

      tx.update(donRef, {
        status: 'REJECTED',
        rejectionReason: reason.trim().slice(0, 290),
        updatedAt: serverTimestamp(),
      });

      const log = buildLog(
        admin,
        'DONATION_REJECTED',
        'donation',
        donationId,
        `Rejected donation ${donationId}: ${reason.trim()}`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);

      const ntf = buildNotification(
        donation.donorId,
        'Donation Rejected',
        `Your donation was rejected: ${reason.trim()}`,
        'DONATION_REJECTED',
        donationId
      );
      tx.set(doc(db, 'notifications', ntf.notificationId), ntf.data);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `donations/${donationId}`);
  }
}

// ==================== SHELTER REQUEST WORKFLOW ====================
export interface CreateRequestInput {
  itemType: ItemType;
  requestedQuantity: number;
  urgency: UrgencyLevel;
  deliveryAddress: string;
  notes?: string;
  beneficiaryCount?: number;
  beneficiaryCategory?: string;
  requiredByDate?: string;
  contactPerson?: string;
  contactPhone?: string;
  reason?: string;
  criticalExplanation?: string;
  deliveryInstructions?: string;
}

export async function createShelterRequest(
  actor: ActorIdentity,
  input: CreateRequestInput
): Promise<string> {
  const requestId = makeId('req');
  const deliveryArea = extractArea(input.deliveryAddress);

  const batch = writeBatch(db);
  batch.set(doc(db, 'shelter_requests', requestId), {
    requestId,
    shelterId: actor.uid,
    shelterName: actor.shelterName || actor.fullName,
    itemType: input.itemType,
    requestedQuantity: Math.floor(input.requestedQuantity),
    approvedQuantity: 0,
    receivedQuantity: 0,
    urgency: input.urgency,
    deliveryArea,
    deliveryAddress: input.deliveryAddress.trim(),
    notes: input.notes?.trim() || '',
    beneficiaryCount: input.beneficiaryCount ?? 0,
    beneficiaryCategory: input.beneficiaryCategory?.trim() || '',
    requiredByDate: input.requiredByDate?.trim() || '',
    contactPerson: input.contactPerson?.trim() || actor.contactPerson || actor.fullName,
    contactPhone: input.contactPhone?.trim() || actor.phone || '',
    reason: input.reason?.trim() || '',
    criticalExplanation: input.criticalExplanation?.trim() || '',
    deliveryInstructions: input.deliveryInstructions?.trim() || '',
    approvalNotes: '',
    status: 'PENDING',
    rejectionReason: '',
    assignedVolunteerId: '',
    assignedVolunteerName: '',
    taskId: '',
    distributionId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const log = buildLog(
    actor,
    'REQUEST_SUBMITTED',
    'shelter_request',
    requestId,
    `${actor.shelterName || actor.fullName} requested ${input.requestedQuantity} ${input.itemType.toLowerCase()}(s) (${input.urgency}).`
  );
  batch.set(doc(db, 'activity_logs', log.logId), log.data);

  const ntf = buildNotification(
    ADMIN_NOTIFICATION_TARGET,
    'New Shelter Request',
    `${actor.shelterName || actor.fullName} requested ${input.requestedQuantity} ${input.itemType.toLowerCase()}(s).`,
    'REQUEST_PENDING',
    requestId
  );
  batch.set(doc(db, 'notifications', ntf.notificationId), ntf.data);

  try {
    await batch.commit();
    return requestId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `shelter_requests/${requestId}`);
  }
}

/**
 * Reserves approved stock atomically WITHOUT deducting physical warehouse stock
 * and WITHOUT creating the distribution or delivery task yet.
 * Call `startDistribution()` afterwards to create the distribution + delivery task.
 */
export async function approveShelterRequest(
  admin: ActorIdentity,
  requestId: string,
  approvedQuantity: number,
  approvalNotes = ''
): Promise<void> {
  const qty = Math.floor(approvedQuantity);
  if (qty <= 0) throw new Error('Approved quantity must be a positive whole number.');

  const opKey = `RES_${requestId}`;

  try {
    await runTransaction(db, async (tx) => {
      const reqRef = doc(db, 'shelter_requests', requestId);
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) throw new Error('Shelter request not found.');
      const request = reqSnap.data() as ShelterRequest;

      if (request.status !== 'PENDING') {
        throw new Error(`Request is already ${request.status}.`);
      }
      if (qty > request.requestedQuantity) {
        throw new Error(`Cannot approve ${qty}; only ${request.requestedQuantity} requested.`);
      }

      const txRef = doc(db, 'inventory_transactions', opKey);
      const existingTx = await tx.get(txRef);
      if (existingTx.exists()) {
        throw new Error('Stock has already been reserved for this request.');
      }

      const invRef = doc(db, 'inventory', request.itemType);
      const invSnap = await tx.get(invRef);
      if (!invSnap.exists()) {
        throw new Error(`No inventory record initialized for ${request.itemType}.`);
      }
      const inv = invSnap.data() as InventoryItem;
      const available = inv.warehouseQuantity - inv.reservedQuantity;

      if (qty > available) {
        throw new Error(
          `Insufficient stock: only ${available} ${request.itemType.toLowerCase()}(s) currently available.`
        );
      }

      const newStatus = qty === request.requestedQuantity ? 'APPROVED' : 'PARTIALLY_APPROVED';

      tx.update(invRef, {
        reservedQuantity: inv.reservedQuantity + qty,
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        operationKey: opKey,
        itemType: request.itemType,
        transactionType: 'STOCK_RESERVED',
        warehouseDelta: 0,
        reservedDelta: qty,
        inTransitDelta: 0,
        distributedDelta: 0,
        lostDelta: 0,
        referenceType: 'shelter_request',
        referenceId: requestId,
        note: `Reserved ${qty} for ${request.shelterName}`,
        performedByUid: admin.uid,
        performedByName: admin.fullName,
        createdAt: serverTimestamp(),
      });

      tx.update(reqRef, {
        approvedQuantity: qty,
        status: newStatus,
        rejectionReason: '',
        approvalNotes: approvalNotes.trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      });

      const log = buildLog(
        admin,
        newStatus === 'APPROVED' ? 'REQUEST_APPROVED' : 'REQUEST_PARTIALLY_APPROVED',
        'shelter_request',
        requestId,
        `Reserved ${qty}/${request.requestedQuantity} ${request.itemType.toLowerCase()}(s) for ${request.shelterName}. Ready to start distribution.`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);

      const ntf = buildNotification(
        request.shelterId,
        newStatus === 'APPROVED' ? 'Request Approved' : 'Request Partially Approved',
        `Approved ${qty} of ${request.requestedQuantity} ${request.itemType.toLowerCase()}(s). Stock is reserved and distribution will start soon.`,
        'REQUEST_APPROVED',
        requestId
      );
      tx.set(doc(db, 'notifications', ntf.notificationId), ntf.data);
    });
    await refreshPlatformStats();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `shelter_requests/${requestId}`);
  }
}

/**
 * Idempotently creates exactly ONE distribution record + ONE delivery task
 * linked to an already-approved shelter request.
 */
export async function startDistribution(
  admin: ActorIdentity,
  requestId: string
): Promise<{ distributionId: string; taskId: string }> {
  const distributionId = `dist_${requestId}`;
  const taskId = `tsk_del_${requestId}`;

  try {
    await runTransaction(db, async (tx) => {
      const reqRef = doc(db, 'shelter_requests', requestId);
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) throw new Error('Shelter request not found.');
      const request = reqSnap.data() as ShelterRequest;

      if (!['APPROVED', 'PARTIALLY_APPROVED'].includes(request.status)) {
        throw new Error(`Only approved requests can start distribution (currently ${request.status}).`);
      }
      if (request.distributionId) {
        throw new Error('Distribution has already been started for this request.');
      }

      const distRef = doc(db, 'distributions', distributionId);
      const distSnap = await tx.get(distRef);
      if (distSnap.exists()) {
        throw new Error('Distribution record already exists for this request.');
      }

      const taskRef = doc(db, 'volunteer_tasks', taskId);
      const taskSnap = await tx.get(taskRef);
      if (taskSnap.exists()) {
        throw new Error('Delivery task already exists for this request.');
      }

      // Leave private addresses/phone BLANK on AVAILABLE task until claimed or assigned
      tx.set(taskRef, {
        taskId,
        taskType: 'DELIVERY',
        volunteerId: '',
        volunteerName: '',
        donationId: '',
        shelterRequestId: requestId,
        distributionId,
        itemType: request.itemType,
        assignedQuantity: request.approvedQuantity,
        actualQuantity: 0,
        pickupArea: DEFAULT_WAREHOUSE_AREA,
        destinationArea: request.deliveryArea,
        pickupAddress: '',
        destinationAddress: '',
        contactPhone: '',
        counterpartyName: request.shelterName,
        assignmentInstructions: request.deliveryInstructions || '',
        status: 'AVAILABLE',
        issueReason: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(distRef, {
        distributionId,
        shelterRequestId: requestId,
        volunteerTaskId: taskId,
        shelterId: request.shelterId,
        shelterName: request.shelterName,
        volunteerId: '',
        volunteerName: '',
        itemType: request.itemType,
        allocatedQuantity: request.approvedQuantity,
        dispatchedQuantity: 0,
        volunteerDeliveredQuantity: 0,
        receivedQuantity: 0,
        returnedQuantity: 0,
        lostQuantity: 0,
        status: 'AWAITING_VOLUNTEER_ASSIGNMENT',
        deliveryAddress: request.deliveryAddress,
        deliveryInstructions: request.deliveryInstructions || '',
        deliveryNotes: '',
        confirmationNotes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(reqRef, {
        taskId,
        distributionId,
        updatedAt: serverTimestamp(),
      });

      const log = buildLog(
        admin,
        'DISTRIBUTION_STARTED',
        'distribution',
        distributionId,
        `Started distribution for ${request.shelterName} (${request.approvedQuantity} ${request.itemType.toLowerCase()}(s)). Awaiting volunteer assignment.`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);

      const ntf = buildNotification(
        request.shelterId,
        'Distribution Started',
        `Your allocation of ${request.approvedQuantity} ${request.itemType.toLowerCase()}(s) is queued for volunteer assignment.`,
        'DISTRIBUTION_STARTED',
        distributionId
      );
      tx.set(doc(db, 'notifications', ntf.notificationId), ntf.data);
    });

    return { distributionId, taskId };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `distributions/${distributionId}`);
  }
}

export async function rejectShelterRequest(
  admin: ActorIdentity,
  requestId: string,
  reason: string
): Promise<void> {
  if (!reason.trim()) throw new Error('Rejection reason is required.');
  try {
    await runTransaction(db, async (tx) => {
      const reqRef = doc(db, 'shelter_requests', requestId);
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) throw new Error('Shelter request not found.');
      const request = reqSnap.data() as ShelterRequest;

      if (request.status !== 'PENDING') {
        throw new Error(`Cannot reject request in ${request.status} status.`);
      }

      tx.update(reqRef, {
        status: 'REJECTED',
        rejectionReason: reason.trim().slice(0, 290),
        updatedAt: serverTimestamp(),
      });

      const log = buildLog(
        admin,
        'REQUEST_REJECTED',
        'shelter_request',
        requestId,
        `Rejected request from ${request.shelterName}: ${reason.trim()}`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);

      const ntf = buildNotification(
        request.shelterId,
        'Request Rejected',
        `Your request was rejected: ${reason.trim()}`,
        'REQUEST_REJECTED',
        requestId
      );
      tx.set(doc(db, 'notifications', ntf.notificationId), ntf.data);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `shelter_requests/${requestId}`);
  }
}

export async function cancelShelterRequest(
  actor: ActorIdentity,
  requestId: string
): Promise<void> {
  const opKey = `RES_REL_${requestId}`;
  try {
    await runTransaction(db, async (tx) => {
      // Phase 1: Read all required documents before any writes
      const reqRef = doc(db, 'shelter_requests', requestId);
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) throw new Error('Shelter request not found.');
      const request = reqSnap.data() as ShelterRequest;

      const isAdminCancel =
        actor.role === 'ngo_admin' &&
        ['APPROVED', 'PARTIALLY_APPROVED', 'DELIVERY_ASSIGNED'].includes(request.status);

      const invRef = doc(db, 'inventory', request.itemType);
      const relTxRef = doc(db, 'inventory_transactions', opKey);
      const tRef = request.taskId ? doc(db, 'volunteer_tasks', request.taskId) : null;

      const [invSnap, existingRel, tSnap] = isAdminCancel
        ? await Promise.all([
            tx.get(invRef),
            tx.get(relTxRef),
            tRef ? tx.get(tRef) : Promise.resolve(null),
          ])
        : [null, null, null];

      // Phase 2: Validate business rules
      if (actor.role !== 'ngo_admin' && request.shelterId !== actor.uid) {
        throw new Error('You do not have permission to cancel this request.');
      }
      if (request.status !== 'PENDING' && !isAdminCancel) {
        throw new Error(`Cannot cancel request in ${request.status} status.`);
      }

      // Phase 3: Perform all writes
      if (request.status === 'PENDING') {
        tx.update(reqRef, { status: 'CANCELLED', updatedAt: serverTimestamp() });
      } else {
        if (
          invSnap &&
          existingRel &&
          invSnap.exists() &&
          !existingRel.exists() &&
          request.approvedQuantity > 0
        ) {
          const inv = invSnap.data() as InventoryItem;
          const releaseAmt = Math.min(request.approvedQuantity, inv.reservedQuantity);
          tx.update(invRef, {
            reservedQuantity: inv.reservedQuantity - releaseAmt,
            updatedAt: serverTimestamp(),
          });
          tx.set(relTxRef, {
            operationKey: opKey,
            itemType: request.itemType,
            transactionType: 'RESERVATION_RELEASED',
            warehouseDelta: 0,
            reservedDelta: -releaseAmt,
            inTransitDelta: 0,
            distributedDelta: 0,
            lostDelta: 0,
            referenceType: 'shelter_request',
            referenceId: requestId,
            note: `Released reservation for cancelled request ${requestId}`,
            performedByUid: actor.uid,
            performedByName: actor.fullName,
            createdAt: serverTimestamp(),
          });
        }

        if (tRef && tSnap && tSnap.exists()) {
          const t = tSnap.data() as VolunteerTask;
          if (!['IN_PROGRESS', 'DELIVERED', 'COMPLETED'].includes(t.status)) {
            tx.update(tRef, {
              status: 'CANCELLED',
              issueReason: 'Allocation cancelled prior to dispatch.',
              updatedAt: serverTimestamp(),
            });
          }
        }
        if (request.distributionId) {
          tx.update(doc(db, 'distributions', request.distributionId), {
            status: 'CANCELLED',
            updatedAt: serverTimestamp(),
          });
        }
        tx.update(reqRef, { status: 'CANCELLED', updatedAt: serverTimestamp() });
      }

      const log = buildLog(
        actor,
        'REQUEST_CANCELLED',
        'shelter_request',
        requestId,
        `Cancelled shelter request ${requestId}.`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);
    });
    await refreshPlatformStats();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `shelter_requests/${requestId}`);
  }
}

export async function cancelDistribution(
  admin: ActorIdentity,
  distributionId: string,
  reason = 'Cancelled prior to dispatch'
): Promise<void> {
  const distSnap = await getDoc(doc(db, 'distributions', distributionId));
  if (!distSnap.exists()) throw new Error('Distribution not found.');
  const dist = distSnap.data() as Distribution;
  if (
    !['AWAITING_VOLUNTEER_ASSIGNMENT', 'ALLOCATED', 'VOLUNTEER_ASSIGNED', 'ACCEPTED'].includes(
      dist.status
    )
  ) {
    throw new Error(
      `Cannot cancel distribution in ${dist.status} status. Dispatched deliveries require discrepancy/return handling.`
    );
  }
  await cancelShelterRequest(admin, dist.shelterRequestId);
  if (reason.trim()) {
    await updateDoc(doc(db, 'distributions', distributionId), {
      confirmationNotes: `Cancelled: ${reason.trim()}`.slice(0, 390),
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  }
}

// ==================== VOLUNTEER TASK WORKFLOW ====================
export async function claimTask(volunteer: ActorIdentity, taskId: string): Promise<void> {
  // Enforce single active assignment and manual availability check
  const volDoc = await getDoc(doc(db, 'users', volunteer.uid));
  if (volDoc.exists()) {
    const vData = volDoc.data() as UserProfile;
    if (!vData.isActive || vData.manualUnavailable) {
      throw new Error(
        'Your volunteer account is currently marked Unavailable. Toggle availability in Profile before claiming tasks.'
      );
    }
  }
  const existingActive = await getActiveTaskForVolunteer(volunteer.uid, taskId);
  if (existingActive) {
    throw new Error(
      `You already have an active ${existingActive.taskType.toLowerCase()} task (${existingActive.status}). Complete it before claiming another.`
    );
  }

  try {
    await runTransaction(db, async (tx) => {
      // Phase 1: Read all required documents before any writes
      const taskRef = doc(db, 'volunteer_tasks', taskId);
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists()) throw new Error('Task not found.');
      const task = taskSnap.data() as VolunteerTask;

      const donRef =
        task.taskType === 'PICKUP' && task.donationId
          ? doc(db, 'donations', task.donationId)
          : null;
      const reqRef =
        task.taskType === 'DELIVERY' && task.shelterRequestId
          ? doc(db, 'shelter_requests', task.shelterRequestId)
          : null;

      const [donSnap, reqSnap] = await Promise.all([
        donRef ? tx.get(donRef) : Promise.resolve(null),
        reqRef ? tx.get(reqRef) : Promise.resolve(null),
      ]);

      // Phase 2: Validate business rules
      if (task.status !== 'AVAILABLE') {
        throw new Error('This task has already been claimed or is no longer available.');
      }

      let pickupAddress = DEFAULT_WAREHOUSE_ADDRESS;
      let destinationAddress = DEFAULT_WAREHOUSE_ADDRESS;
      let contactPhone = 'Coordinator Desk';
      let don: Donation | null = null;
      let req: ShelterRequest | null = null;

      if (donRef) {
        if (!donSnap || !donSnap.exists()) throw new Error('Linked donation not found.');
        don = donSnap.data() as Donation;
        pickupAddress = don.pickupAddress;
        contactPhone = don.contactPhone;
        destinationAddress = DEFAULT_WAREHOUSE_ADDRESS;
      } else if (reqRef) {
        if (!reqSnap || !reqSnap.exists()) throw new Error('Linked shelter request not found.');
        req = reqSnap.data() as ShelterRequest;
        pickupAddress = DEFAULT_WAREHOUSE_ADDRESS;
        destinationAddress = req.deliveryAddress;
        contactPhone = req.contactPhone || 'Shelter Intake';
      }

      // Phase 3: Perform all writes
      if (donRef && don) {
        tx.update(donRef, {
          status: 'PICKUP_ASSIGNED',
          assignedVolunteerId: volunteer.uid,
          assignedVolunteerName: volunteer.fullName,
          updatedAt: serverTimestamp(),
        });

        const ntf = buildNotification(
          don.donorId,
          'Volunteer Assigned for Pickup',
          `${volunteer.fullName} claimed your pickup task.`,
          'PICKUP_ASSIGNED',
          don.donationId
        );
        tx.set(doc(db, 'notifications', ntf.notificationId), ntf.data);
      } else if (reqRef && req) {
        tx.update(reqRef, {
          status: 'DELIVERY_ASSIGNED',
          assignedVolunteerId: volunteer.uid,
          assignedVolunteerName: volunteer.fullName,
          updatedAt: serverTimestamp(),
        });

        if (task.distributionId) {
          tx.update(doc(db, 'distributions', task.distributionId), {
            volunteerId: volunteer.uid,
            volunteerName: volunteer.fullName,
            status: 'VOLUNTEER_ASSIGNED',
            assignedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        const ntf = buildNotification(
          req.shelterId,
          'Delivery Volunteer Assigned',
          `${volunteer.fullName} will deliver your approved winter supplies.`,
          'DELIVERY_ASSIGNED',
          req.requestId
        );
        tx.set(doc(db, 'notifications', ntf.notificationId), ntf.data);
      }

      tx.update(taskRef, {
        volunteerId: volunteer.uid,
        volunteerName: volunteer.fullName,
        pickupAddress,
        destinationAddress,
        contactPhone,
        status: 'ASSIGNED',
        assignedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const log = buildLog(
        volunteer,
        'TASK_CLAIMED',
        'volunteer_task',
        taskId,
        `${volunteer.fullName} claimed ${task.taskType.toLowerCase()} task (${task.assignedQuantity} ${task.itemType.toLowerCase()}(s)).`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `volunteer_tasks/${taskId}`);
  }
}

export async function assignTask(
  admin: ActorIdentity,
  taskId: string,
  volunteer: { uid: string; fullName: string },
  assignmentInstructions = ''
): Promise<void> {
  const volDoc = await getDoc(doc(db, 'users', volunteer.uid));
  if (volDoc.exists()) {
    const vData = volDoc.data() as UserProfile;
    if (!vData.isActive || vData.manualUnavailable) {
      throw new Error(`${volunteer.fullName} is currently marked Unavailable.`);
    }
  }
  const existingActive = await getActiveTaskForVolunteer(volunteer.uid, taskId);
  if (existingActive) {
    throw new Error(
      `${volunteer.fullName} already has an active ${existingActive.taskType.toLowerCase()} task (${existingActive.status}). Choose an available volunteer.`
    );
  }

  try {
    await runTransaction(db, async (tx) => {
      // Phase 1: Read all required documents before any writes
      const taskRef = doc(db, 'volunteer_tasks', taskId);
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists()) throw new Error('Task not found.');
      const task = taskSnap.data() as VolunteerTask;

      const donRef =
        task.taskType === 'PICKUP' && task.donationId
          ? doc(db, 'donations', task.donationId)
          : null;
      const reqRef =
        task.taskType === 'DELIVERY' && task.shelterRequestId
          ? doc(db, 'shelter_requests', task.shelterRequestId)
          : null;

      const [donSnap, reqSnap] = await Promise.all([
        donRef ? tx.get(donRef) : Promise.resolve(null),
        reqRef ? tx.get(reqRef) : Promise.resolve(null),
      ]);

      // Phase 2: Validate business rules
      if (!['AVAILABLE', 'ASSIGNED', 'ACCEPTED'].includes(task.status)) {
        throw new Error(`Cannot assign or reassign a task in ${task.status} status.`);
      }

      let pickupAddress = task.pickupAddress || DEFAULT_WAREHOUSE_ADDRESS;
      let destinationAddress = task.destinationAddress || DEFAULT_WAREHOUSE_ADDRESS;
      let contactPhone = task.contactPhone || 'Coordinator Desk';
      const don = donSnap && donSnap.exists() ? (donSnap.data() as Donation) : null;
      const req = reqSnap && reqSnap.exists() ? (reqSnap.data() as ShelterRequest) : null;

      if (don) {
        pickupAddress = don.pickupAddress;
        contactPhone = don.contactPhone;
        destinationAddress = DEFAULT_WAREHOUSE_ADDRESS;
      } else if (req) {
        pickupAddress = DEFAULT_WAREHOUSE_ADDRESS;
        destinationAddress = req.deliveryAddress;
        contactPhone = req.contactPhone || 'Shelter Intake';
      }

      // Phase 3: Perform all writes
      if (donRef && don) {
        tx.update(donRef, {
          status: 'PICKUP_ASSIGNED',
          assignedVolunteerId: volunteer.uid,
          assignedVolunteerName: volunteer.fullName,
          updatedAt: serverTimestamp(),
        });
        const donorNtf = buildNotification(
          don.donorId,
          'Volunteer Assigned for Pickup',
          `${volunteer.fullName} has been assigned to collect your donation.`,
          'PICKUP_ASSIGNED',
          don.donationId
        );
        tx.set(doc(db, 'notifications', donorNtf.notificationId), donorNtf.data);
      } else if (reqRef && req) {
        tx.update(reqRef, {
          status: 'DELIVERY_ASSIGNED',
          assignedVolunteerId: volunteer.uid,
          assignedVolunteerName: volunteer.fullName,
          updatedAt: serverTimestamp(),
        });
        if (task.distributionId) {
          tx.update(doc(db, 'distributions', task.distributionId), {
            volunteerId: volunteer.uid,
            volunteerName: volunteer.fullName,
            status: 'VOLUNTEER_ASSIGNED',
            deliveryInstructions: assignmentInstructions.trim().slice(0, 300),
            assignedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        const shNtf = buildNotification(
          req.shelterId,
          'Delivery Volunteer Assigned',
          `${volunteer.fullName} has been assigned to deliver your winter supplies.`,
          'DELIVERY_ASSIGNED',
          task.distributionId || req.requestId
        );
        tx.set(doc(db, 'notifications', shNtf.notificationId), shNtf.data);
      }

      tx.update(taskRef, {
        volunteerId: volunteer.uid,
        volunteerName: volunteer.fullName,
        pickupAddress,
        destinationAddress,
        contactPhone,
        assignmentInstructions: assignmentInstructions.trim().slice(0, 300),
        status: 'ASSIGNED',
        assignedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const ntf = buildNotification(
        volunteer.uid,
        'New Task Assigned',
        `Admin assigned you a ${task.taskType.toLowerCase()} task (${task.assignedQuantity} ${task.itemType.toLowerCase()}(s)).`,
        'TASK_ASSIGNED',
        taskId
      );
      tx.set(doc(db, 'notifications', ntf.notificationId), ntf.data);

      const log = buildLog(
        admin,
        'TASK_ASSIGNED',
        'volunteer_task',
        taskId,
        `Assigned ${task.taskType.toLowerCase()} task ${taskId} to ${volunteer.fullName}.`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `volunteer_tasks/${taskId}`);
  }
}

export async function publishTaskToOpenPool(
  admin: ActorIdentity,
  taskId: string
): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const taskRef = doc(db, 'volunteer_tasks', taskId);
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists()) throw new Error('Task not found.');
      const task = taskSnap.data() as VolunteerTask;

      if (!['AVAILABLE', 'ASSIGNED', 'ACCEPTED', 'FAILED'].includes(task.status)) {
        throw new Error(`Cannot publish a task in ${task.status} status.`);
      }

      // Reset private address fields for privacy while in open pool
      tx.update(taskRef, {
        volunteerId: '',
        volunteerName: '',
        pickupAddress: '',
        destinationAddress: '',
        contactPhone: '',
        issueReason: '',
        status: 'AVAILABLE',
        updatedAt: serverTimestamp(),
      });

      if (task.taskType === 'PICKUP' && task.donationId) {
        tx.update(doc(db, 'donations', task.donationId), {
          status: 'APPROVED',
          assignedVolunteerId: '',
          assignedVolunteerName: '',
          updatedAt: serverTimestamp(),
        });
      } else if (task.taskType === 'DELIVERY' && task.shelterRequestId) {
        tx.update(doc(db, 'shelter_requests', task.shelterRequestId), {
          status: 'APPROVED',
          assignedVolunteerId: '',
          assignedVolunteerName: '',
          updatedAt: serverTimestamp(),
        });
        if (task.distributionId) {
          tx.update(doc(db, 'distributions', task.distributionId), {
            volunteerId: '',
            volunteerName: '',
            status: 'AWAITING_VOLUNTEER_ASSIGNMENT',
            updatedAt: serverTimestamp(),
          });
        }
      }

      const log = buildLog(
        admin,
        'TASK_PUBLISHED',
        'volunteer_task',
        taskId,
        `Published ${task.taskType.toLowerCase()} task ${taskId} for available volunteers to claim.`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `volunteer_tasks/${taskId}`);
  }
}

export async function reopenFailedTask(admin: ActorIdentity, taskId: string): Promise<void> {
  await publishTaskToOpenPool(admin, taskId);
}

export async function acceptTask(volunteer: ActorIdentity, taskId: string): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const taskRef = doc(db, 'volunteer_tasks', taskId);
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists()) throw new Error('Task not found.');
      const task = taskSnap.data() as VolunteerTask;

      if (task.volunteerId !== volunteer.uid && volunteer.role !== 'ngo_admin') {
        throw new Error('This task is assigned to another volunteer.');
      }
      if (task.status !== 'ASSIGNED') {
        throw new Error(`Task must be ASSIGNED to accept (currently ${task.status}).`);
      }

      tx.update(taskRef, {
        status: 'ACCEPTED',
        updatedAt: serverTimestamp(),
      });

      if (task.taskType === 'DELIVERY' && task.distributionId) {
        tx.update(doc(db, 'distributions', task.distributionId), {
          status: 'ACCEPTED',
          acceptedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const log = buildLog(
        volunteer,
        'TASK_ACCEPTED',
        'volunteer_task',
        taskId,
        `${volunteer.fullName} accepted ${task.taskType.toLowerCase()} task ${taskId}.`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `volunteer_tasks/${taskId}`);
  }
}

export async function startTask(volunteer: ActorIdentity, taskId: string): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      // Phase 1: Read all required documents before any writes
      const taskRef = doc(db, 'volunteer_tasks', taskId);
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists()) throw new Error('Task not found.');
      const task = taskSnap.data() as VolunteerTask;

      const isDelivery = task.taskType === 'DELIVERY';
      const distId = task.distributionId;
      const opKey = `DISP_${distId}`;
      const txRef = doc(db, 'inventory_transactions', opKey);
      const invRef = doc(db, 'inventory', task.itemType);
      const reqRef =
        isDelivery && task.shelterRequestId
          ? doc(db, 'shelter_requests', task.shelterRequestId)
          : null;

      const [existingTx, invSnap, reqSnap] = isDelivery
        ? await Promise.all([
            tx.get(txRef),
            tx.get(invRef),
            reqRef ? tx.get(reqRef) : Promise.resolve(null),
          ])
        : [null, null, null];

      // Phase 2: Validate business rules
      if (task.volunteerId !== volunteer.uid && volunteer.role !== 'ngo_admin') {
        throw new Error('You cannot start another volunteer’s task.');
      }
      if (task.status !== 'ACCEPTED') {
        throw new Error('Please accept the task before starting.');
      }

      let inv: InventoryItem | null = null;
      const qty = task.assignedQuantity;
      if (isDelivery) {
        if (existingTx && existingTx.exists()) {
          throw new Error('Delivery has already been dispatched.');
        }
        if (!invSnap || !invSnap.exists()) throw new Error('Inventory record missing.');
        inv = invSnap.data() as InventoryItem;
        if (inv.reservedQuantity < qty || inv.warehouseQuantity < qty) {
          throw new Error('Insufficient reserved stock to dispatch this delivery.');
        }
      }

      // Phase 3: Perform all writes
      if (isDelivery && inv) {
        tx.update(invRef, {
          warehouseQuantity: inv.warehouseQuantity - qty,
          reservedQuantity: inv.reservedQuantity - qty,
          inTransitQuantity: inv.inTransitQuantity + qty,
          updatedAt: serverTimestamp(),
        });

        tx.set(txRef, {
          operationKey: opKey,
          itemType: task.itemType,
          transactionType: 'DELIVERY_DISPATCHED',
          warehouseDelta: -qty,
          reservedDelta: -qty,
          inTransitDelta: qty,
          distributedDelta: 0,
          lostDelta: 0,
          referenceType: 'distribution',
          referenceId: distId,
          note: `Dispatched ${qty} ${task.itemType.toLowerCase()}(s) to ${task.counterpartyName}`,
          performedByUid: volunteer.uid,
          performedByName: volunteer.fullName,
          createdAt: serverTimestamp(),
        });

        if (reqRef && reqSnap && reqSnap.exists()) {
          const req = reqSnap.data() as ShelterRequest;
          tx.update(reqRef, {
            status: 'IN_TRANSIT',
            updatedAt: serverTimestamp(),
          });
          const shNtf = buildNotification(
            req.shelterId,
            'Delivery In Transit',
            `${volunteer.fullName} dispatched ${qty} ${task.itemType.toLowerCase()}(s) to your shelter.`,
            'IN_TRANSIT',
            distId || req.requestId
          );
          tx.set(doc(db, 'notifications', shNtf.notificationId), shNtf.data);
        }
        if (distId) {
          tx.update(doc(db, 'distributions', distId), {
            dispatchedQuantity: qty,
            status: 'IN_TRANSIT',
            dispatchedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }

      tx.update(taskRef, {
        status: 'IN_PROGRESS',
        startedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const log = buildLog(
        volunteer,
        isDelivery ? 'DELIVERY_DISPATCHED' : 'PICKUP_STARTED',
        'volunteer_task',
        taskId,
        `${volunteer.fullName} started ${task.taskType.toLowerCase()} for ${qty} ${task.itemType.toLowerCase()}(s).`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);
    });
    await refreshPlatformStats();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `volunteer_tasks/${taskId}`);
  }
}

export async function confirmPickup(
  volunteer: ActorIdentity,
  taskId: string,
  actualQuantity: number,
  extra?: { collectionCondition?: string; pickupNotes?: string; quantityDiffReason?: string }
): Promise<void> {
  const qty = Math.floor(actualQuantity);
  if (qty <= 0) {
    throw new Error('Collected quantity must be positive. Use Report Issue for a failed pickup.');
  }

  try {
    await runTransaction(db, async (tx) => {
      // Phase 1: Read all required documents before any writes
      const taskRef = doc(db, 'volunteer_tasks', taskId);
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists()) throw new Error('Task not found.');
      const task = taskSnap.data() as VolunteerTask;

      const donRef = task.donationId ? doc(db, 'donations', task.donationId) : null;
      const donSnap = donRef ? await tx.get(donRef) : null;

      // Phase 2: Validate business rules
      if (task.taskType !== 'PICKUP') throw new Error('Not a pickup task.');
      if (task.volunteerId !== volunteer.uid && volunteer.role !== 'ngo_admin') {
        throw new Error('Not assigned to this volunteer.');
      }
      if (task.status !== 'IN_PROGRESS') {
        throw new Error('Start pickup before confirming collected items.');
      }
      if (qty > task.assignedQuantity) {
        throw new Error(
          `Collected quantity (${qty}) exceeds submitted quantity (${task.assignedQuantity}). Ask admin to adjust.`
        );
      }
      if (qty !== task.assignedQuantity && !extra?.quantityDiffReason?.trim()) {
        throw new Error('Please provide a reason explaining the quantity difference.');
      }

      // Phase 3: Perform all writes
      tx.update(taskRef, {
        actualQuantity: qty,
        collectionCondition: extra?.collectionCondition || '',
        pickupNotes: (extra?.pickupNotes || '').trim().slice(0, 300),
        quantityDiffReason: (extra?.quantityDiffReason || '').trim().slice(0, 300),
        status: 'PICKED_UP',
        updatedAt: serverTimestamp(),
      });

      if (donRef && donSnap && donSnap.exists()) {
        const don = donSnap.data() as Donation;
        tx.update(donRef, {
          collectedQuantity: qty,
          status: 'PICKED_UP',
          updatedAt: serverTimestamp(),
        });

        const ntf = buildNotification(
          don.donorId,
          'Donation Picked Up',
          `${volunteer.fullName} collected ${qty} ${task.itemType.toLowerCase()}(s). On the way to warehouse.`,
          'DONATION_PICKED_UP',
          don.donationId
        );
        tx.set(doc(db, 'notifications', ntf.notificationId), ntf.data);
      }

      const log = buildLog(
        volunteer,
        'PICKUP_CONFIRMED',
        'volunteer_task',
        taskId,
        `${volunteer.fullName} collected ${qty} ${task.itemType.toLowerCase()}(s). Awaiting warehouse handover.`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `volunteer_tasks/${taskId}`);
  }
}

export async function confirmWarehouseHandover(
  volunteer: ActorIdentity,
  taskId: string,
  acceptedQuantity: number,
  handoverNotes = ''
): Promise<void> {
  const qty = Math.floor(acceptedQuantity);
  if (qty <= 0) throw new Error('Accepted warehouse quantity must be greater than zero.');

  try {
    let completedDonationId = '';
    await runTransaction(db, async (tx) => {
      // Phase 1: Read all required documents before any writes
      const taskRef = doc(db, 'volunteer_tasks', taskId);
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists()) throw new Error('Task not found.');
      const task = taskSnap.data() as VolunteerTask;

      const opKey = `DON_REC_${task.donationId}`;
      const txRef = doc(db, 'inventory_transactions', opKey);
      const invRef = doc(db, 'inventory', task.itemType);
      const donRef = task.donationId ? doc(db, 'donations', task.donationId) : null;

      const [existingTx, invSnap, donSnap] = await Promise.all([
        tx.get(txRef),
        tx.get(invRef),
        donRef ? tx.get(donRef) : Promise.resolve(null),
      ]);

      // Phase 2: Validate business rules
      if (task.taskType !== 'PICKUP') throw new Error('Not a pickup task.');
      if (task.volunteerId !== volunteer.uid && volunteer.role !== 'ngo_admin') {
        throw new Error('Not assigned to this volunteer.');
      }
      if (task.status === 'COMPLETED') {
        throw new Error('Warehouse handover has already been recorded.');
      }
      if (task.status !== 'PICKED_UP') {
        throw new Error('Confirm pickup first before completing warehouse handover.');
      }
      if (existingTx.exists()) {
        throw new Error('Inventory already updated for this donation.');
      }
      if (!invSnap.exists()) throw new Error('Inventory item missing.');
      const inv = invSnap.data() as InventoryItem;

      completedDonationId = task.donationId || '';

      // Phase 3: Perform all writes
      tx.update(invRef, {
        warehouseQuantity: inv.warehouseQuantity + qty,
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        operationKey: opKey,
        itemType: task.itemType,
        transactionType: 'DONATION_RECEIVED',
        warehouseDelta: qty,
        reservedDelta: 0,
        inTransitDelta: 0,
        distributedDelta: 0,
        lostDelta: 0,
        referenceType: 'donation',
        referenceId: task.donationId,
        note: `Received ${qty} ${task.itemType.toLowerCase()}(s) at warehouse from ${task.counterpartyName}`,
        performedByUid: volunteer.uid,
        performedByName: volunteer.fullName,
        createdAt: serverTimestamp(),
      });

      tx.update(taskRef, {
        actualQuantity: qty,
        handoverNotes: handoverNotes.trim().slice(0, 300),
        status: 'COMPLETED',
        transportCompletedAt: serverTimestamp(),
        completedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (donRef && donSnap && donSnap.exists()) {
        const don = donSnap.data() as Donation;
        tx.update(donRef, {
          collectedQuantity: qty,
          status: 'COLLECTED',
          collectedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const ntf = buildNotification(
          don.donorId,
          'Received at Warehouse',
          `Your ${qty} ${task.itemType.toLowerCase()}(s) arrived at the Blanket Run warehouse and are now available for shelters.`,
          'DONATION_COLLECTED',
          don.donationId
        );
        tx.set(doc(db, 'notifications', ntf.notificationId), ntf.data);
      }

      const log = buildLog(
        volunteer,
        'WAREHOUSE_HANDOVER',
        'donation',
        task.donationId || taskId,
        `Added ${qty} ${task.itemType.toLowerCase()}(s) to warehouse stock.`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);
    });
    // External side effects run strictly outside the transaction callback
    await refreshPlatformStats();
    if (completedDonationId) {
      await generateCertificateForDonation(completedDonationId).catch((certErr) => {
        console.warn('Automatic certificate issuance deferred for retry:', certErr);
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `volunteer_tasks/${taskId}`);
  }
}

export async function markDelivered(
  volunteer: ActorIdentity,
  taskId: string,
  deliveryNotes: string,
  extra?: { actualQuantity?: number; receiverName?: string; quantityDiffReason?: string }
): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      // Phase 1: Read all required documents before any writes
      const taskRef = doc(db, 'volunteer_tasks', taskId);
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists()) throw new Error('Task not found.');
      const task = taskSnap.data() as VolunteerTask;

      const reqRef = task.shelterRequestId
        ? doc(db, 'shelter_requests', task.shelterRequestId)
        : null;
      const reqSnap = reqRef ? await tx.get(reqRef) : null;

      // Phase 2: Validate business rules
      if (task.taskType !== 'DELIVERY') throw new Error('Not a delivery task.');
      if (task.volunteerId !== volunteer.uid && volunteer.role !== 'ngo_admin') {
        throw new Error('Not assigned to this volunteer.');
      }
      if (task.status !== 'IN_PROGRESS') {
        throw new Error('Start delivery before marking delivered.');
      }

      const deliveredQty =
        extra?.actualQuantity !== undefined ? Math.floor(extra.actualQuantity) : task.assignedQuantity;
      if (deliveredQty < 0 || deliveredQty > task.assignedQuantity) {
        throw new Error(`Delivered quantity must be between 0 and ${task.assignedQuantity}.`);
      }
      if (deliveredQty !== task.assignedQuantity && !extra?.quantityDiffReason?.trim()) {
        throw new Error('Please explain why delivered quantity differs from assigned quantity.');
      }

      // Phase 3: Perform all writes
      tx.update(taskRef, {
        status: 'DELIVERED',
        actualQuantity: deliveredQty,
        receiverName: (extra?.receiverName || '').trim().slice(0, 100),
        deliveryNotes: deliveryNotes.trim().slice(0, 300),
        quantityDiffReason: (extra?.quantityDiffReason || '').trim().slice(0, 300),
        transportCompletedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (task.distributionId) {
        tx.update(doc(db, 'distributions', task.distributionId), {
          status: 'AWAITING_CONFIRMATION',
          volunteerDeliveredQuantity: deliveredQty,
          receiverName: (extra?.receiverName || '').trim().slice(0, 100),
          deliveryNotes: `${deliveryNotes.trim()}${
            extra?.quantityDiffReason?.trim() ? ` · Note: ${extra.quantityDiffReason.trim()}` : ''
          }`.slice(0, 390),
          deliveredAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (reqRef && reqSnap && reqSnap.exists()) {
        const req = reqSnap.data() as ShelterRequest;
        tx.update(reqRef, {
          status: 'AWAITING_CONFIRMATION',
          updatedAt: serverTimestamp(),
        });

        const ntf = buildNotification(
          req.shelterId,
          'Delivery Arrived — Please Confirm',
          `${volunteer.fullName} marked ${deliveredQty} ${task.itemType.toLowerCase()}(s) as delivered. Confirm actual received quantity.`,
          'AWAITING_CONFIRMATION',
          task.distributionId || req.requestId
        );
        tx.set(doc(db, 'notifications', ntf.notificationId), ntf.data);
      }

      const log = buildLog(
        volunteer,
        'DELIVERY_DROPPED',
        'volunteer_task',
        taskId,
        `Marked ${deliveredQty} ${task.itemType.toLowerCase()}(s) delivered to ${task.counterpartyName}. Volunteer now available.`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `volunteer_tasks/${taskId}`);
  }
}

export async function reportTaskIssue(
  volunteer: ActorIdentity,
  taskId: string,
  reason: string,
  issueCategory = 'Other'
): Promise<void> {
  if (!reason.trim()) throw new Error('Please describe the issue.');
  try {
    await runTransaction(db, async (tx) => {
      const taskRef = doc(db, 'volunteer_tasks', taskId);
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists()) throw new Error('Task not found.');
      const task = taskSnap.data() as VolunteerTask;

      if (task.volunteerId !== volunteer.uid && volunteer.role !== 'ngo_admin') {
        throw new Error('Not authorized to report an issue on this task.');
      }
      if (['COMPLETED', 'CANCELLED', 'FAILED'].includes(task.status)) {
        throw new Error('Task is already closed.');
      }

      tx.update(taskRef, {
        status: 'FAILED',
        issueCategory: issueCategory.trim().slice(0, 60),
        issueReason: reason.trim().slice(0, 290),
        updatedAt: serverTimestamp(),
      });

      const ntf = buildNotification(
        ADMIN_NOTIFICATION_TARGET,
        `Task Issue Reported (${task.taskType})`,
        `${volunteer.fullName} reported "${issueCategory}": ${reason.trim()}`,
        'TASK_FAILED',
        taskId
      );
      tx.set(doc(db, 'notifications', ntf.notificationId), ntf.data);

      const log = buildLog(
        volunteer,
        'TASK_FAILED',
        'volunteer_task',
        taskId,
        `Issue on ${task.taskType.toLowerCase()} task ${taskId}: ${reason.trim()}`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `volunteer_tasks/${taskId}`);
  }
}

export async function cancelTask(
  admin: ActorIdentity,
  taskId: string,
  reason: string
): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const taskRef = doc(db, 'volunteer_tasks', taskId);
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists()) throw new Error('Task not found.');
      const task = taskSnap.data() as VolunteerTask;
      if (['COMPLETED', 'CANCELLED', 'IN_PROGRESS', 'PICKED_UP', 'DELIVERED'].includes(task.status)) {
        throw new Error(`Cannot cancel a task once it is ${task.status}.`);
      }

      tx.update(taskRef, {
        status: 'CANCELLED',
        issueReason: reason.trim().slice(0, 290),
        updatedAt: serverTimestamp(),
      });

      const log = buildLog(
        admin,
        'TASK_CANCELLED',
        'volunteer_task',
        taskId,
        `Cancelled task ${taskId}: ${reason.trim()}`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `volunteer_tasks/${taskId}`);
  }
}

// ==================== SHELTER RECEIPT & DISCREPANCY ====================
export async function confirmDistributionReceipt(
  shelter: ActorIdentity,
  distributionId: string,
  receivedQuantity: number,
  confirmationNotes: string,
  extra?: { receiverName?: string; receivedCondition?: string; discrepancyReason?: string }
): Promise<'COMPLETED' | 'DISCREPANCY'> {
  const qty = Math.floor(receivedQuantity);
  if (qty < 0) throw new Error('Received quantity cannot be negative.');

  let outcome: 'COMPLETED' | 'DISCREPANCY' = 'COMPLETED';
  const opKey = `CONF_${distributionId}`;

  try {
    await runTransaction(db, async (tx) => {
      const distRef = doc(db, 'distributions', distributionId);
      const distSnap = await tx.get(distRef);
      if (!distSnap.exists()) throw new Error('Distribution not found.');
      const dist = distSnap.data() as Distribution;

      if (shelter.role !== 'ngo_admin' && dist.shelterId !== shelter.uid) {
        throw new Error('You cannot confirm another shelter’s delivery.');
      }
      if (dist.status !== 'AWAITING_CONFIRMATION') {
        throw new Error(`Distribution is ${dist.status}, not awaiting confirmation.`);
      }
      if (qty > dist.dispatchedQuantity) {
        throw new Error(
          `Received quantity (${qty}) cannot exceed dispatched quantity (${dist.dispatchedQuantity}).`
        );
      }
      if (qty !== dist.dispatchedQuantity && !extra?.discrepancyReason?.trim()) {
        throw new Error('Please provide a discrepancy reason for the missing quantity.');
      }

      const txRef = doc(db, 'inventory_transactions', opKey);
      const existingTx = await tx.get(txRef);
      if (existingTx.exists()) {
        throw new Error('Receipt has already been confirmed.');
      }

      const invRef = doc(db, 'inventory', dist.itemType);
      const invSnap = await tx.get(invRef);
      if (!invSnap.exists()) throw new Error('Inventory missing.');
      const inv = invSnap.data() as InventoryItem;

      if (inv.inTransitQuantity < qty) {
        throw new Error('In-transit stock balance inconsistency detected.');
      }

      outcome = qty === dist.dispatchedQuantity ? 'COMPLETED' : 'DISCREPANCY';

      tx.update(invRef, {
        inTransitQuantity: inv.inTransitQuantity - qty,
        distributedQuantity: inv.distributedQuantity + qty,
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        operationKey: opKey,
        itemType: dist.itemType,
        transactionType: 'DELIVERY_CONFIRMED',
        warehouseDelta: 0,
        reservedDelta: 0,
        inTransitDelta: -qty,
        distributedDelta: qty,
        lostDelta: 0,
        referenceType: 'distribution',
        referenceId: distributionId,
        note:
          outcome === 'COMPLETED'
            ? `${dist.shelterName} confirmed full receipt of ${qty}.`
            : `${dist.shelterName} received ${qty}/${dist.dispatchedQuantity}; discrepancy flagged.`,
        performedByUid: shelter.uid,
        performedByName: shelter.fullName,
        createdAt: serverTimestamp(),
      });

      tx.update(distRef, {
        receivedQuantity: qty,
        status: outcome,
        confirmationNotes: confirmationNotes.trim().slice(0, 390),
        receiverName: (extra?.receiverName || shelter.fullName).trim().slice(0, 100),
        receivedCondition: (extra?.receivedCondition || 'Good').trim().slice(0, 60),
        discrepancyReason: (extra?.discrepancyReason || '').trim().slice(0, 300),
        confirmedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(doc(db, 'shelter_requests', dist.shelterRequestId), {
        receivedQuantity: qty,
        status: outcome,
        updatedAt: serverTimestamp(),
      });

      if (outcome === 'COMPLETED') {
        tx.update(doc(db, 'volunteer_tasks', dist.volunteerTaskId), {
          status: 'COMPLETED',
          completedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const adminNtf = buildNotification(
          ADMIN_NOTIFICATION_TARGET,
          'Distribution Completed',
          `${dist.shelterName} confirmed receipt of all ${qty} ${dist.itemType.toLowerCase()}(s).`,
          'DISTRIBUTION_COMPLETED',
          distributionId
        );
        tx.set(doc(db, 'notifications', adminNtf.notificationId), adminNtf.data);
      } else {
        const missing = dist.dispatchedQuantity - qty;
        const adminNtf = buildNotification(
          ADMIN_NOTIFICATION_TARGET,
          'Delivery Discrepancy Flagged',
          `${dist.shelterName} received ${qty}/${dist.dispatchedQuantity} (${missing} missing). Review and resolve in Distributions.`,
          'DISCREPANCY',
          distributionId
        );
        tx.set(doc(db, 'notifications', adminNtf.notificationId), adminNtf.data);
      }

      const log = buildLog(
        shelter,
        outcome === 'COMPLETED' ? 'RECEIPT_CONFIRMED' : 'RECEIPT_DISCREPANCY',
        'distribution',
        distributionId,
        outcome === 'COMPLETED'
          ? `${dist.shelterName} confirmed all ${qty} ${dist.itemType.toLowerCase()}(s).`
          : `${dist.shelterName} flagged mismatch: ${qty} of ${dist.dispatchedQuantity} received.`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);
    });
    await refreshPlatformStats();
    return outcome;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `distributions/${distributionId}`);
  }
}

export async function resolveDiscrepancy(
  admin: ActorIdentity,
  distributionId: string,
  returnedQuantity: number,
  lostQuantity: number,
  note: string
): Promise<void> {
  const retQty = Math.floor(returnedQuantity);
  const lostQty = Math.floor(lostQuantity);
  if (retQty < 0 || lostQty < 0) {
    throw new Error('Quantities must be non-negative.');
  }

  try {
    await runTransaction(db, async (tx) => {
      const distRef = doc(db, 'distributions', distributionId);
      const distSnap = await tx.get(distRef);
      if (!distSnap.exists()) throw new Error('Distribution not found.');
      const dist = distSnap.data() as Distribution;

      if (dist.status !== 'DISCREPANCY') {
        throw new Error('Only discrepancy distributions can be resolved.');
      }

      const missing = dist.dispatchedQuantity - dist.receivedQuantity;
      if (retQty + lostQty !== missing) {
        throw new Error(
          `Returned (${retQty}) + Lost (${lostQty}) must equal missing quantity (${missing}).`
        );
      }

      const invRef = doc(db, 'inventory', dist.itemType);
      const invSnap = await tx.get(invRef);
      if (!invSnap.exists()) throw new Error('Inventory missing.');
      const inv = invSnap.data() as InventoryItem;

      if (inv.inTransitQuantity < missing) {
        throw new Error('Insufficient in-transit quantity to resolve.');
      }

      tx.update(invRef, {
        inTransitQuantity: inv.inTransitQuantity - missing,
        warehouseQuantity: inv.warehouseQuantity + retQty,
        lostQuantity: inv.lostQuantity + lostQty,
        updatedAt: serverTimestamp(),
      });

      if (retQty > 0) {
        const retKey = `RET_${distributionId}`;
        tx.set(doc(db, 'inventory_transactions', retKey), {
          operationKey: retKey,
          itemType: dist.itemType,
          transactionType: 'STOCK_RETURNED',
          warehouseDelta: retQty,
          reservedDelta: 0,
          inTransitDelta: -retQty,
          distributedDelta: 0,
          lostDelta: 0,
          referenceType: 'distribution',
          referenceId: distributionId,
          note: note.trim() || `Returned ${retQty} items to warehouse`,
          performedByUid: admin.uid,
          performedByName: admin.fullName,
          createdAt: serverTimestamp(),
        });
      }

      if (lostQty > 0) {
        const lostKey = `LOST_${distributionId}`;
        tx.set(doc(db, 'inventory_transactions', lostKey), {
          operationKey: lostKey,
          itemType: dist.itemType,
          transactionType: 'STOCK_LOST',
          warehouseDelta: 0,
          reservedDelta: 0,
          inTransitDelta: -lostQty,
          distributedDelta: 0,
          lostDelta: lostQty,
          referenceType: 'distribution',
          referenceId: distributionId,
          note: note.trim() || `Recorded ${lostQty} lost/damaged items`,
          performedByUid: admin.uid,
          performedByName: admin.fullName,
          createdAt: serverTimestamp(),
        });
      }

      tx.update(distRef, {
        returnedQuantity: retQty,
        lostQuantity: lostQty,
        status: 'COMPLETED',
        confirmationNotes: `${dist.confirmationNotes ? `${dist.confirmationNotes} · ` : ''}Resolved: ${retQty} returned, ${lostQty} lost.`.slice(0, 390),
        updatedAt: serverTimestamp(),
      });

      tx.update(doc(db, 'shelter_requests', dist.shelterRequestId), {
        status: 'COMPLETED',
        updatedAt: serverTimestamp(),
      });

      tx.update(doc(db, 'volunteer_tasks', dist.volunteerTaskId), {
        status: 'COMPLETED',
        completedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const log = buildLog(
        admin,
        'DISCREPANCY_RESOLVED',
        'distribution',
        distributionId,
        `Resolved discrepancy on ${distributionId}: ${retQty} returned, ${lostQty} lost.`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);
    });
    await refreshPlatformStats();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `distributions/${distributionId}`);
  }
}

// ==================== ADMIN REGISTRATION APPROVALS ====================
export async function approveAdminRequest(
  admin: ActorIdentity,
  requestId: string,
  reviewNote = 'Approved by authorized administrator'
): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const reqRef = doc(db, 'admin_requests', requestId);
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) throw new Error('Admin registration request not found.');
      const req = reqSnap.data() as AdminRegistrationRequest;
      if (req.status !== 'PENDING') {
        throw new Error(`Request is already ${req.status}.`);
      }

      const userRef = doc(db, 'users', req.uid);
      tx.set(userRef, {
        uid: req.uid,
        fullName: req.fullName,
        email: req.email,
        phone: req.phone,
        role: 'ngo_admin',
        shelterName: '',
        shelterAddress: '',
        organizationName: req.organizationName,
        organizationAddress: req.organizationAddress,
        city: req.city,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(reqRef, {
        status: 'APPROVED',
        reviewNote: reviewNote.trim().slice(0, 290),
        updatedAt: serverTimestamp(),
      });

      const log = buildLog(
        admin,
        'ADMIN_REQUEST_APPROVED',
        'admin_request',
        requestId,
        `Approved NGO Admin access request for ${req.fullName} (${req.email}).`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `admin_requests/${requestId}`);
  }
}

export async function rejectAdminRequest(
  admin: ActorIdentity,
  requestId: string,
  reviewNote = 'Declined by administrator'
): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const reqRef = doc(db, 'admin_requests', requestId);
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) throw new Error('Admin registration request not found.');
      const req = reqSnap.data() as AdminRegistrationRequest;
      if (req.status !== 'PENDING') {
        throw new Error(`Request is already ${req.status}.`);
      }

      tx.update(reqRef, {
        status: 'REJECTED',
        reviewNote: reviewNote.trim().slice(0, 290),
        updatedAt: serverTimestamp(),
      });

      const log = buildLog(
        admin,
        'ADMIN_REQUEST_REJECTED',
        'admin_request',
        requestId,
        `Rejected NGO Admin access request for ${req.fullName} (${req.email}).`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `admin_requests/${requestId}`);
  }
}
