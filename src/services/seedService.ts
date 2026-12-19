import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { DEFAULT_WAREHOUSE_ADDRESS, DEFAULT_WAREHOUSE_AREA } from '../lib/media';
import type { ActorIdentity } from '../types';

export const DEMO_PERSONAS = {
  donorKunal: {
    uid: 'demo_donor_kunal',
    fullName: 'Kunal Patil',
    email: 'donor@blanketrun.demo',
    phone: '+91 98230 11223',
    role: 'donor' as const,
    shelterName: '',
    shelterAddress: '',
  },
  donorSneha: {
    uid: 'demo_donor_sneha',
    fullName: 'Sneha Desai',
    email: 'sneha@blanketrun.demo',
    phone: '+91 98230 44556',
    role: 'donor' as const,
    shelterName: '',
    shelterAddress: '',
  },
  volunteer1: {
    uid: 'demo_volunteer_1',
    fullName: 'Aarav Mehta',
    email: 'volunteer@blanketrun.demo',
    phone: '+91 98230 77889',
    role: 'volunteer' as const,
    shelterName: '',
    shelterAddress: '',
  },
  volunteer2: {
    uid: 'demo_volunteer_2',
    fullName: 'Priya Nair',
    email: 'volunteer2@blanketrun.demo',
    phone: '+91 98230 99001',
    role: 'volunteer' as const,
    shelterName: '',
    shelterAddress: '',
  },
  shelterHope: {
    uid: 'demo_shelter_hope',
    fullName: 'Hope Shelter',
    email: 'shelter@blanketrun.demo',
    phone: '+91 98230 33445',
    role: 'shelter' as const,
    shelterName: 'Hope Shelter',
    shelterAddress: '14 Riverbend Road, North Ward',
  },
};

export async function initializeInventoryIfMissing(): Promise<void> {
  try {
    const bRef = doc(db, 'inventory', 'BLANKET');
    const jRef = doc(db, 'inventory', 'JACKET');
    const [bSnap, jSnap] = await Promise.all([getDoc(bRef), getDoc(jRef)]);
    const batch = writeBatch(db);
    let dirty = false;

    if (!bSnap.exists()) {
      batch.set(bRef, {
        itemType: 'BLANKET',
        warehouseQuantity: 0,
        reservedQuantity: 0,
        inTransitQuantity: 0,
        distributedQuantity: 0,
        lostQuantity: 0,
        updatedAt: serverTimestamp(),
      });
      dirty = true;
    }
    if (!jSnap.exists()) {
      batch.set(jRef, {
        itemType: 'JACKET',
        warehouseQuantity: 0,
        reservedQuantity: 0,
        inTransitQuantity: 0,
        distributedQuantity: 0,
        lostQuantity: 0,
        updatedAt: serverTimestamp(),
      });
      dirty = true;
    }
    if (dirty) {
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'inventory');
  }
}

export async function seedDemoWorkspace(admin: ActorIdentity): Promise<boolean> {
  try {
    const metaRef = doc(db, 'meta', 'seed');
    const metaSnap = await getDoc(metaRef);
    if (metaSnap.exists() && metaSnap.data()?.seeded === true) {
      return false;
    }

    const batch = writeBatch(db);

    // 1. Seed demo volunteer/donor/shelter records for assignment & preview
    Object.values(DEMO_PERSONAS).forEach((persona) => {
      batch.set(doc(db, 'users', persona.uid), {
        uid: persona.uid,
        fullName: persona.fullName,
        email: persona.email,
        phone: persona.phone,
        role: persona.role,
        shelterName: persona.shelterName,
        shelterAddress: persona.shelterAddress,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    // 2. Seed mathematically consistent inventory totals matching transactions below
    // Blankets: received (120 + 50 + 30 = 200), reserved (40), inTransit (0), distributed (45) => warehouse = 155, available = 115
    // Jackets: received (145), reserved (0), inTransit (0), distributed (25) => warehouse = 120, available = 120
    batch.set(doc(db, 'inventory', 'BLANKET'), {
      itemType: 'BLANKET',
      warehouseQuantity: 155,
      reservedQuantity: 40,
      inTransitQuantity: 0,
      distributedQuantity: 45,
      lostQuantity: 0,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'inventory', 'JACKET'), {
      itemType: 'JACKET',
      warehouseQuantity: 120,
      reservedQuantity: 0,
      inTransitQuantity: 0,
      distributedQuantity: 25,
      lostQuantity: 0,
      updatedAt: serverTimestamp(),
    });

    // 3. Seed donations matching the reference dashboard rows
    batch.set(doc(db, 'donations', 'don_seed_kunal_50'), {
      donationId: 'don_seed_kunal_50',
      donorId: DEMO_PERSONAS.donorKunal.uid,
      donorName: 'Kunal Patil',
      itemType: 'BLANKET',
      submittedQuantity: 50,
      collectedQuantity: 50,
      condition: 'NEW',
      pickupArea: 'Kothrud West',
      pickupAddress: '28 Oakwood Residency, Kothrud West',
      contactPhone: '+91 98230 11223',
      preferredPickupDate: '2026-12-16',
      notes: 'Packed neatly in two waterproof bags.',
      status: 'COLLECTED',
      rejectionReason: '',
      assignedVolunteerId: DEMO_PERSONAS.volunteer1.uid,
      assignedVolunteerName: 'Aarav Mehta',
      taskId: 'tsk_seed_pickup_1',
      collectedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'donations', 'don_seed_sneha_20'), {
      donationId: 'don_seed_sneha_20',
      donorId: DEMO_PERSONAS.donorSneha.uid,
      donorName: 'Sneha Desai',
      itemType: 'JACKET',
      submittedQuantity: 20,
      collectedQuantity: 0,
      condition: 'GOOD',
      pickupArea: 'Baner East',
      pickupAddress: '11 Maple Heights, Baner East',
      contactPhone: '+91 98230 44556',
      preferredPickupDate: '2026-12-20',
      notes: 'Clean adult insulated winter jackets.',
      status: 'PENDING',
      rejectionReason: '',
      assignedVolunteerId: '',
      assignedVolunteerName: '',
      taskId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'donations', 'don_seed_rahul_30'), {
      donationId: 'don_seed_rahul_30',
      donorId: DEMO_PERSONAS.donorKunal.uid,
      donorName: 'Rahul More',
      itemType: 'BLANKET',
      submittedQuantity: 30,
      collectedQuantity: 30,
      condition: 'NEW',
      pickupArea: 'Viman Nagar',
      pickupAddress: '7B Sunrise Enclave, Viman Nagar',
      contactPhone: '+91 98230 55441',
      preferredPickupDate: '2026-12-14',
      notes: 'Heavy fleece winter blankets.',
      status: 'COLLECTED',
      rejectionReason: '',
      assignedVolunteerId: DEMO_PERSONAS.volunteer2.uid,
      assignedVolunteerName: 'Priya Nair',
      taskId: 'tsk_seed_pickup_2',
      collectedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'donations', 'don_seed_kunal_jkt'), {
      donationId: 'don_seed_kunal_jkt',
      donorId: DEMO_PERSONAS.donorKunal.uid,
      donorName: 'Kunal Patil',
      itemType: 'JACKET',
      submittedQuantity: 10,
      collectedQuantity: 0,
      condition: 'GOOD',
      pickupArea: 'Kothrud West',
      pickupAddress: '28 Oakwood Residency, Kothrud West',
      contactPhone: '+91 98230 11223',
      preferredPickupDate: '2026-12-21',
      notes: 'Mixed sizes M/L/XL winter jackets.',
      status: 'PENDING',
      rejectionReason: '',
      assignedVolunteerId: '',
      assignedVolunteerName: '',
      taskId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 4. Seed shelter requests matching reference dashboard rows
    batch.set(doc(db, 'shelter_requests', 'req_seed_hope_40'), {
      requestId: 'req_seed_hope_40',
      shelterId: DEMO_PERSONAS.shelterHope.uid,
      shelterName: 'Hope Shelter',
      itemType: 'BLANKET',
      requestedQuantity: 40,
      approvedQuantity: 40,
      receivedQuantity: 0,
      urgency: 'HIGH',
      deliveryArea: 'North Ward',
      deliveryAddress: '14 Riverbend Road, North Ward',
      notes: 'Cold snap arriving this weekend; beds prepared.',
      status: 'APPROVED',
      rejectionReason: '',
      assignedVolunteerId: '',
      assignedVolunteerName: '',
      taskId: 'tsk_seed_delivery_avail',
      distributionId: 'dist_seed_hope_40',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'shelter_requests', 'req_seed_care_25'), {
      requestId: 'req_seed_care_25',
      shelterId: DEMO_PERSONAS.shelterHope.uid,
      shelterName: 'Care Home',
      itemType: 'JACKET',
      requestedQuantity: 25,
      approvedQuantity: 0,
      receivedQuantity: 0,
      urgency: 'NORMAL',
      deliveryArea: 'East Market',
      deliveryAddress: '92 Civic Lane, East Market',
      notes: 'Night shelter residents need warm coats.',
      status: 'PENDING',
      rejectionReason: '',
      assignedVolunteerId: '',
      assignedVolunteerName: '',
      taskId: '',
      distributionId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'shelter_requests', 'req_seed_hands_50'), {
      requestId: 'req_seed_hands_50',
      shelterId: DEMO_PERSONAS.shelterHope.uid,
      shelterName: 'Helping Hands',
      itemType: 'BLANKET',
      requestedQuantity: 50,
      approvedQuantity: 0,
      receivedQuantity: 0,
      urgency: 'CRITICAL',
      deliveryArea: 'South Station',
      deliveryAddress: '5 Transit Square, South Station',
      notes: 'Urgent winter relief blankets for incoming families.',
      status: 'PENDING',
      rejectionReason: '',
      assignedVolunteerId: '',
      assignedVolunteerName: '',
      taskId: '',
      distributionId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 5. Seed volunteer tasks (1 available delivery task with blank private address!)
    batch.set(doc(db, 'volunteer_tasks', 'tsk_seed_delivery_avail'), {
      taskId: 'tsk_seed_delivery_avail',
      taskType: 'DELIVERY',
      volunteerId: '',
      volunteerName: '',
      donationId: '',
      shelterRequestId: 'req_seed_hope_40',
      distributionId: 'dist_seed_hope_40',
      itemType: 'BLANKET',
      assignedQuantity: 40,
      actualQuantity: 0,
      pickupArea: DEFAULT_WAREHOUSE_AREA,
      destinationArea: 'North Ward',
      pickupAddress: '',
      destinationAddress: '',
      contactPhone: '',
      counterpartyName: 'Hope Shelter',
      status: 'AVAILABLE',
      issueReason: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'volunteer_tasks', 'tsk_seed_pickup_1'), {
      taskId: 'tsk_seed_pickup_1',
      taskType: 'PICKUP',
      volunteerId: DEMO_PERSONAS.volunteer1.uid,
      volunteerName: 'Aarav Mehta',
      donationId: 'don_seed_kunal_50',
      shelterRequestId: '',
      distributionId: '',
      itemType: 'BLANKET',
      assignedQuantity: 50,
      actualQuantity: 50,
      pickupArea: 'Kothrud West',
      destinationArea: DEFAULT_WAREHOUSE_AREA,
      pickupAddress: '28 Oakwood Residency, Kothrud West',
      destinationAddress: DEFAULT_WAREHOUSE_ADDRESS,
      contactPhone: '+91 98230 11223',
      counterpartyName: 'Kunal Patil',
      status: 'COMPLETED',
      issueReason: '',
      completedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 6. Seed distributions
    batch.set(doc(db, 'distributions', 'dist_seed_hope_40'), {
      distributionId: 'dist_seed_hope_40',
      shelterRequestId: 'req_seed_hope_40',
      volunteerTaskId: 'tsk_seed_delivery_avail',
      shelterId: DEMO_PERSONAS.shelterHope.uid,
      shelterName: 'Hope Shelter',
      volunteerId: '',
      volunteerName: '',
      itemType: 'BLANKET',
      allocatedQuantity: 40,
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

    batch.set(doc(db, 'distributions', 'dist_seed_done_blk'), {
      distributionId: 'dist_seed_done_blk',
      shelterRequestId: 'req_seed_prev_blk',
      volunteerTaskId: 'tsk_seed_prev_blk',
      shelterId: DEMO_PERSONAS.shelterHope.uid,
      shelterName: 'Hope Shelter',
      volunteerId: DEMO_PERSONAS.volunteer1.uid,
      volunteerName: 'Aarav Mehta',
      itemType: 'BLANKET',
      allocatedQuantity: 45,
      dispatchedQuantity: 45,
      receivedQuantity: 45,
      returnedQuantity: 0,
      lostQuantity: 0,
      status: 'COMPLETED',
      deliveryNotes: 'Delivered before dusk to intake desk.',
      confirmationNotes: 'All 45 blankets received in dry condition.',
      confirmedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 7. Seed immutable inventory ledger transactions
    const seedTxs = [
      {
        operationKey: 'SEED_OPEN_BLK',
        itemType: 'BLANKET',
        transactionType: 'DONATION_RECEIVED',
        warehouseDelta: 120,
        reservedDelta: 0,
        inTransitDelta: 0,
        distributedDelta: 0,
        lostDelta: 0,
        referenceType: 'donation',
        referenceId: 'don_seed_opening',
        note: 'Opening community winter blanket drive',
      },
      {
        operationKey: 'DON_REC_don_seed_kunal_50',
        itemType: 'BLANKET',
        transactionType: 'DONATION_RECEIVED',
        warehouseDelta: 50,
        reservedDelta: 0,
        inTransitDelta: 0,
        distributedDelta: 0,
        lostDelta: 0,
        referenceType: 'donation',
        referenceId: 'don_seed_kunal_50',
        note: 'Received 50 blankets from Kunal Patil',
      },
      {
        operationKey: 'DON_REC_don_seed_rahul_30',
        itemType: 'BLANKET',
        transactionType: 'DONATION_RECEIVED',
        warehouseDelta: 30,
        reservedDelta: 0,
        inTransitDelta: 0,
        distributedDelta: 0,
        lostDelta: 0,
        referenceType: 'donation',
        referenceId: 'don_seed_rahul_30',
        note: 'Received 30 blankets from Rahul More',
      },
      {
        operationKey: 'CONF_dist_seed_done_blk',
        itemType: 'BLANKET',
        transactionType: 'DELIVERY_CONFIRMED',
        warehouseDelta: -45,
        reservedDelta: 0,
        inTransitDelta: 0,
        distributedDelta: 45,
        lostDelta: 0,
        referenceType: 'distribution',
        referenceId: 'dist_seed_done_blk',
        note: 'Hope Shelter confirmed receipt of 45 blankets',
      },
      {
        operationKey: 'RES_req_seed_hope_40',
        itemType: 'BLANKET',
        transactionType: 'STOCK_RESERVED',
        warehouseDelta: 0,
        reservedDelta: 40,
        inTransitDelta: 0,
        distributedDelta: 0,
        lostDelta: 0,
        referenceType: 'shelter_request',
        referenceId: 'req_seed_hope_40',
        note: 'Reserved 40 blankets for Hope Shelter',
      },
      {
        operationKey: 'SEED_OPEN_JKT',
        itemType: 'JACKET',
        transactionType: 'DONATION_RECEIVED',
        warehouseDelta: 145,
        reservedDelta: 0,
        inTransitDelta: 0,
        distributedDelta: 0,
        lostDelta: 0,
        referenceType: 'donation',
        referenceId: 'don_seed_opening_jkt',
        note: 'Opening community winter jacket drive',
      },
      {
        operationKey: 'CONF_dist_seed_done_jkt',
        itemType: 'JACKET',
        transactionType: 'DELIVERY_CONFIRMED',
        warehouseDelta: -25,
        reservedDelta: 0,
        inTransitDelta: 0,
        distributedDelta: 25,
        lostDelta: 0,
        referenceType: 'distribution',
        referenceId: 'dist_seed_done_jkt',
        note: 'Care Home confirmed receipt of 25 jackets',
      },
    ];

    seedTxs.forEach((tx) => {
      batch.set(doc(db, 'inventory_transactions', tx.operationKey), {
        ...tx,
        performedByUid: admin.uid,
        performedByName: admin.fullName,
        createdAt: serverTimestamp(),
      });
    });

    // 8. Seed initial activity log + notification + public summary
    batch.set(doc(db, 'activity_logs', 'log_seed_init'), {
      logId: 'log_seed_init',
      userId: admin.uid,
      userName: admin.fullName,
      userRole: admin.role,
      action: 'DEMO_DATA_SEEDED',
      entityType: 'system',
      entityId: 'workspace',
      description: 'Initialized sample donations, inventory ledger, shelter requests, and volunteer tasks.',
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'notifications', 'ntf_seed_admin'), {
      notificationId: 'ntf_seed_admin',
      userId: admin.uid,
      title: '2 Donations Awaiting Approval',
      message: 'Sneha Desai (20 Jackets) and Kunal Patil (10 Jackets) are pending review.',
      notificationType: 'DONATION_PENDING',
      referenceId: 'don_seed_sneha_20',
      isRead: false,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'platform_stats', 'summary'), {
      totalDonations: 4,
      availableStock: 235,
      distributedItems: 70,
      completedDeliveries: 2,
      updatedAt: serverTimestamp(),
    });

    batch.set(metaRef, {
      seeded: true,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'meta/seed');
  }
}
