import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { DEFAULT_WAREHOUSE_ADDRESS, DEFAULT_WAREHOUSE_AREA } from '../lib/media';
import { extractArea, makeId } from '../lib/format';
import type {
  ActorIdentity,
  ActivityLog,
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
  VolunteerTask,
} from '../types';

export function availableStock(item: InventoryItem | undefined | null): number {
  if (!item) return 0;
  return Math.max(0, item.warehouseQuantity - item.reservedQuantity);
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

async function getFirstAdminUid(fallbackUid: string): Promise<string> {
  try {
    const q = query(
      collection(db, 'users'),
      where('role', '==', 'ngo_admin'),
      limit(1)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      return snap.docs[0].id;
    }
  } catch {
    // Non-admin callers cannot list users; fallback to caller context notification target
  }
  return fallbackUid;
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
      query(collection(db, 'volunteer_tasks'), orderBy('createdAt', 'desc'), limit(120))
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

export async function listNotifications(userId: string): Promise<NotificationItem[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'notifications'), where('userId', '==', userId), limit(60))
    );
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
      query(collection(db, 'users'), where('role', '==', 'volunteer'), limit(60))
    );
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .filter((u) => u.isActive);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

// ==================== NOTIFICATIONS ====================
export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'notifications'),
        where('userId', '==', userId),
        where('isRead', '==', false),
        limit(50)
      )
    );
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => {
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
  const adminUid = await getFirstAdminUid(actor.uid);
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
    adminUid,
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
  const taskId = makeId('tsk');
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

      // Leave exact address/phone BLANK on AVAILABLE task to protect donor privacy until claimed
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
  const adminUid = await getFirstAdminUid(actor.uid);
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
    adminUid,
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

export async function approveShelterRequest(
  admin: ActorIdentity,
  requestId: string,
  approvedQuantity: number,
  approvalNotes = ''
): Promise<void> {
  const qty = Math.floor(approvedQuantity);
  if (qty <= 0) throw new Error('Approved quantity must be a positive whole number.');

  const taskId = makeId('tsk');
  const distributionId = makeId('dist');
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

      tx.set(doc(db, 'volunteer_tasks', taskId), {
        taskId,
        taskType: 'DELIVERY',
        volunteerId: '',
        volunteerName: '',
        donationId: '',
        shelterRequestId: requestId,
        distributionId,
        itemType: request.itemType,
        assignedQuantity: qty,
        actualQuantity: 0,
        pickupArea: DEFAULT_WAREHOUSE_AREA,
        destinationArea: request.deliveryArea,
        pickupAddress: '',
        destinationAddress: '',
        contactPhone: '',
        counterpartyName: request.shelterName,
        status: 'AVAILABLE',
        issueReason: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'distributions', distributionId), {
        distributionId,
        shelterRequestId: requestId,
        volunteerTaskId: taskId,
        shelterId: request.shelterId,
        shelterName: request.shelterName,
        volunteerId: '',
        volunteerName: '',
        itemType: request.itemType,
        allocatedQuantity: qty,
        dispatchedQuantity: 0,
        receivedQuantity: 0,
        returnedQuantity: 0,
        lostQuantity: 0,
        status: 'ALLOCATED',
        deliveryNotes: '',
        confirmationNotes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(reqRef, {
        approvedQuantity: qty,
        status: newStatus,
        taskId,
        distributionId,
        rejectionReason: '',
        approvalNotes: approvalNotes.trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      });

      const log = buildLog(
        admin,
        newStatus === 'APPROVED' ? 'REQUEST_APPROVED' : 'REQUEST_PARTIALLY_APPROVED',
        'shelter_request',
        requestId,
        `Reserved ${qty}/${request.requestedQuantity} ${request.itemType.toLowerCase()}(s) for ${request.shelterName}.`
      );
      tx.set(doc(db, 'activity_logs', log.logId), log.data);

      const ntf = buildNotification(
        request.shelterId,
        newStatus === 'APPROVED' ? 'Request Approved' : 'Request Partially Approved',
        `Approved ${qty} of ${request.requestedQuantity} ${request.itemType.toLowerCase()}(s). Delivery task queued.`,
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
      const reqRef = doc(db, 'shelter_requests', requestId);
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) throw new Error('Shelter request not found.');
      const request = reqSnap.data() as ShelterRequest;

      if (actor.role !== 'ngo_admin' && request.shelterId !== actor.uid) {
        throw new Error('You do not have permission to cancel this request.');
      }

      if (request.status === 'PENDING') {
        tx.update(reqRef, { status: 'CANCELLED', updatedAt: serverTimestamp() });
      } else if (
        actor.role === 'ngo_admin' &&
        ['APPROVED', 'PARTIALLY_APPROVED', 'DELIVERY_ASSIGNED'].includes(request.status)
      ) {
        // Release reserved inventory before dispatch
        const invRef = doc(db, 'inventory', request.itemType);
        const invSnap = await tx.get(invRef);
        const relTxRef = doc(db, 'inventory_transactions', opKey);
        const existingRel = await tx.get(relTxRef);

        if (invSnap.exists() && !existingRel.exists() && request.approvedQuantity > 0) {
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

        if (request.taskId) {
          tx.update(doc(db, 'volunteer_tasks', request.taskId), {
            status: 'CANCELLED',
            issueReason: 'Allocation cancelled prior to dispatch.',
            updatedAt: serverTimestamp(),
          });
        }
        if (request.distributionId) {
          tx.update(doc(db, 'distributions', request.distributionId), {
            status: 'CANCELLED',
            updatedAt: serverTimestamp(),
          });
        }
        tx.update(reqRef, { status: 'CANCELLED', updatedAt: serverTimestamp() });
      } else {
        throw new Error(`Cannot cancel request in ${request.status} status.`);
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

// ==================== VOLUNTEER TASK WORKFLOW ====================
export async function claimTask(volunteer: ActorIdentity, taskId: string): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const taskRef = doc(db, 'volunteer_tasks', taskId);
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists()) throw new Error('Task not found.');
      const task = taskSnap.data() as VolunteerTask;

      if (task.status !== 'AVAILABLE') {
        throw new Error('This task has already been claimed or is no longer available.');
      }

      let pickupAddress = DEFAULT_WAREHOUSE_ADDRESS;
      let destinationAddress = DEFAULT_WAREHOUSE_ADDRESS;
      let contactPhone = 'Coordinator Desk';

      if (task.taskType === 'PICKUP' && task.donationId) {
        const donRef = doc(db, 'donations', task.donationId);
        const donSnap = await tx.get(donRef);
        if (!donSnap.exists()) throw new Error('Linked donation not found.');
        const don = donSnap.data() as Donation;
        pickupAddress = don.pickupAddress;
        contactPhone = don.contactPhone;
        destinationAddress = DEFAULT_WAREHOUSE_ADDRESS;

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
      } else if (task.taskType === 'DELIVERY' && task.shelterRequestId) {
        const reqRef = doc(db, 'shelter_requests', task.shelterRequestId);
        const reqSnap = await tx.get(reqRef);
        if (!reqSnap.exists()) throw new Error('Linked shelter request not found.');
        const req = reqSnap.data() as ShelterRequest;
        pickupAddress = DEFAULT_WAREHOUSE_ADDRESS;
        destinationAddress = req.deliveryAddress;
        contactPhone = 'Shelter Intake';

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
  try {
    await runTransaction(db, async (tx) => {
      const taskRef = doc(db, 'volunteer_tasks', taskId);
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists()) throw new Error('Task not found.');
      const task = taskSnap.data() as VolunteerTask;

      if (!['AVAILABLE', 'ASSIGNED', 'ACCEPTED'].includes(task.status)) {
        throw new Error(`Cannot assign or reassign a task in ${task.status} status.`);
      }

      let pickupAddress = task.pickupAddress || DEFAULT_WAREHOUSE_ADDRESS;
      let destinationAddress = task.destinationAddress || DEFAULT_WAREHOUSE_ADDRESS;
      let contactPhone = task.contactPhone || 'Coordinator Desk';

      if (task.taskType === 'PICKUP' && task.donationId) {
        const donRef = doc(db, 'donations', task.donationId);
        const donSnap = await tx.get(donRef);
        if (donSnap.exists()) {
          const don = donSnap.data() as Donation;
          pickupAddress = don.pickupAddress;
          contactPhone = don.contactPhone;
          destinationAddress = DEFAULT_WAREHOUSE_ADDRESS;
          tx.update(donRef, {
            status: 'PICKUP_ASSIGNED',
            assignedVolunteerId: volunteer.uid,
            assignedVolunteerName: volunteer.fullName,
            updatedAt: serverTimestamp(),
          });
        }
      } else if (task.taskType === 'DELIVERY' && task.shelterRequestId) {
        const reqRef = doc(db, 'shelter_requests', task.shelterRequestId);
        const reqSnap = await tx.get(reqRef);
        if (reqSnap.exists()) {
          const req = reqSnap.data() as ShelterRequest;
          pickupAddress = DEFAULT_WAREHOUSE_ADDRESS;
          destinationAddress = req.deliveryAddress;
          contactPhone = req.contactPhone || 'Shelter Intake';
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
              updatedAt: serverTimestamp(),
            });
          }
        }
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
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `volunteer_tasks/${taskId}`);
  }
}

export async function startTask(volunteer: ActorIdentity, taskId: string): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const taskRef = doc(db, 'volunteer_tasks', taskId);
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists()) throw new Error('Task not found.');
      const task = taskSnap.data() as VolunteerTask;

      if (task.volunteerId !== volunteer.uid && volunteer.role !== 'ngo_admin') {
        throw new Error('You cannot start another volunteer’s task.');
      }
      if (task.status !== 'ACCEPTED') {
        throw new Error('Please accept the task before starting.');
      }

      if (task.taskType === 'DELIVERY') {
        // Atomic dispatch: move reserved stock from warehouse -> in_transit
        const distId = task.distributionId;
        const opKey = `DISP_${distId}`;
        const txRef = doc(db, 'inventory_transactions', opKey);
        const existingTx = await tx.get(txRef);
        if (existingTx.exists()) {
          throw new Error('Delivery has already been dispatched.');
        }

        const invRef = doc(db, 'inventory', task.itemType);
        const invSnap = await tx.get(invRef);
        if (!invSnap.exists()) throw new Error('Inventory record missing.');
        const inv = invSnap.data() as InventoryItem;

        const qty = task.assignedQuantity;
        if (inv.reservedQuantity < qty || inv.warehouseQuantity < qty) {
          throw new Error('Insufficient reserved stock to dispatch this delivery.');
        }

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

        if (task.shelterRequestId) {
          tx.update(doc(db, 'shelter_requests', task.shelterRequestId), {
            status: 'IN_TRANSIT',
            updatedAt: serverTimestamp(),
          });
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
        task.taskType === 'DELIVERY' ? 'DELIVERY_DISPATCHED' : 'PICKUP_STARTED',
        'volunteer_task',
        taskId,
        `${volunteer.fullName} started ${task.taskType.toLowerCase()} for ${task.assignedQuantity} ${task.itemType.toLowerCase()}(s).`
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
      const taskRef = doc(db, 'volunteer_tasks', taskId);
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists()) throw new Error('Task not found.');
      const task = taskSnap.data() as VolunteerTask;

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

      tx.update(taskRef, {
        actualQuantity: qty,
        collectionCondition: extra?.collectionCondition || '',
        pickupNotes: (extra?.pickupNotes || '').trim().slice(0, 300),
        quantityDiffReason: (extra?.quantityDiffReason || '').trim().slice(0, 300),
        status: 'PICKED_UP',
        updatedAt: serverTimestamp(),
      });

      if (task.donationId) {
        const donRef = doc(db, 'donations', task.donationId);
        const donSnap = await tx.get(donRef);
        if (donSnap.exists()) {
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
    await runTransaction(db, async (tx) => {
      const taskRef = doc(db, 'volunteer_tasks', taskId);
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists()) throw new Error('Task not found.');
      const task = taskSnap.data() as VolunteerTask;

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

      const opKey = `DON_REC_${task.donationId}`;
      const txRef = doc(db, 'inventory_transactions', opKey);
      const existingTx = await tx.get(txRef);
      if (existingTx.exists()) {
        throw new Error('Inventory already updated for this donation.');
      }

      const invRef = doc(db, 'inventory', task.itemType);
      const invSnap = await tx.get(invRef);
      if (!invSnap.exists()) throw new Error('Inventory item missing.');
      const inv = invSnap.data() as InventoryItem;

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
        completedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (task.donationId) {
        const donRef = doc(db, 'donations', task.donationId);
        const donSnap = await tx.get(donRef);
        if (donSnap.exists()) {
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
    await refreshPlatformStats();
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
      const taskRef = doc(db, 'volunteer_tasks', taskId);
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists()) throw new Error('Task not found.');
      const task = taskSnap.data() as VolunteerTask;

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

      tx.update(taskRef, {
        status: 'DELIVERED',
        actualQuantity: deliveredQty,
        receiverName: (extra?.receiverName || '').trim().slice(0, 100),
        deliveryNotes: deliveryNotes.trim().slice(0, 300),
        quantityDiffReason: (extra?.quantityDiffReason || '').trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      });

      if (task.distributionId) {
        tx.update(doc(db, 'distributions', task.distributionId), {
          status: 'AWAITING_CONFIRMATION',
          deliveryNotes: `${deliveryNotes.trim()}${
            extra?.quantityDiffReason?.trim() ? ` · Note: ${extra.quantityDiffReason.trim()}` : ''
          }`.slice(0, 390),
          deliveredAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (task.shelterRequestId) {
        const reqRef = doc(db, 'shelter_requests', task.shelterRequestId);
        const reqSnap = await tx.get(reqRef);
        if (reqSnap.exists()) {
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
      }

      const log = buildLog(
        volunteer,
        'DELIVERY_DROPPED',
        'volunteer_task',
        taskId,
        `Marked ${deliveredQty} ${task.itemType.toLowerCase()}(s) delivered to ${task.counterpartyName}.`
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
