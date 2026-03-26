import admin from 'firebase-admin';

const serviceAccount = {
  type: 'service_account',
  project_id: process.env.FIREBASE_PROJECT_ID,
  private_key: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
  client_email: process.env.FIREBASE_CLIENT_EMAIL,
};

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

const db = admin.firestore();

export const firebaseService = {
  // Collections
  incidents: db.collection('incidents'),
  alerts: db.collection('alerts'),
  users: db.collection('users'),
  teams: db.collection('teams'),
  oncallSchedules: db.collection('oncall_schedules'),
  postMortems: db.collection('post_mortems'),
  metrics: db.collection('metrics'),
  
  // Helper methods
  async getDocument(collection, id) {
    const doc = await db.collection(collection).doc(id).get();
    return doc.exists ? { id: doc.id, ...doc.data() } : null;
  },
  
  async queryDocuments(collection, filters = []) {
    let query = db.collection(collection);
    
    filters.forEach(({ field, operator, value }) => {
      query = query.where(field, operator, value);
    });
    
    const snapshot = await query.get();
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  },
  
  async createDocument(collection, data) {
    const docRef = await db.collection(collection).add({
      ...data,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    return docRef.id;
  },
  
  async updateDocument(collection, id, data) {
    await db.collection(collection).doc(id).update({
      ...data,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  },
  
  async deleteDocument(collection, id) {
    await db.collection(collection).doc(id).delete();
  },
};

export default admin;
