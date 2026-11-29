import { openSpots, startDate, today } from "./model.mjs";

const sdk = "https://www.gstatic.com/firebasejs/13.4.0";

export async function connectFirebase(config) {
  const [{ initializeApp }, authApi, f] = await Promise.all([
    import(sdk + "/firebase-app.js"),
    import(sdk + "/firebase-auth.js"),
    import(sdk + "/firebase-firestore.js"),
  ]);
  const app = initializeApp(config);
  const auth = authApi.getAuth(app);
  const db = f.getFirestore(app);
  const activities = f.collection(db, "activities");
  const messagesFor = id => f.collection(db, "activities", id, "messages");
  const memberRef = (uid, id) => f.doc(db, "users", uid, "joinedActivities", id);
  const readActivity = async id => {
    const snapshot = await f.getDoc(f.doc(activities, id));
    return snapshot.exists() ? { ...snapshot.data(), id: snapshot.id } : null;
  };

  return {
    watchUser: callback => authApi.onAuthStateChanged(auth, callback),
    signIn: (email, password) => authApi.signInWithEmailAndPassword(auth, email, password),
    signOut: () => authApi.signOut(auth),
    async readFeed(uid, detailId) {
      const [feed, memberships, blocked] = await Promise.all([
        f.getDocs(f.query(activities, f.orderBy("createdAt", "desc"), f.limit(120))),
        f.getDocs(f.collection(db, "users", uid, "joinedActivities")),
        f.getDocs(f.collection(db, "users", uid, "blockedUsers")),
      ]);
      const joined = new Set(memberships.docs.map(row => row.id));
      const blockedIds = new Set(blocked.docs.map(row => row.id));
      const all = new Map(feed.docs.map(row => [row.id, { ...row.data(), id: row.id }]));
      const extraIds = [...new Set([...joined, ...(detailId ? [detailId] : [])])].filter(id => !all.has(id));
      for (const plan of await Promise.all(extraIds.map(readActivity))) {
        if (plan) all.set(plan.id, plan);
      }
      return { plans: [...all.values()].filter(plan => !blockedIds.has(plan.organizerId)), joined, blockedIds };
    },
    watchMessages(id, onMessages, onError) {
      const query = f.query(messagesFor(id), f.orderBy("createdAt", "asc"), f.limitToLast(200));
      return f.onSnapshot(query, snapshot => {
        onMessages(snapshot.docs.map(row => {
          const message = row.data({ serverTimestamps: "estimate" });
          return { ...message, timestamp: message.createdAt?.toMillis?.() };
        }));
      }, onError);
    },
    async sendMessage(user, id, text) {
      const profile = await f.getDoc(f.doc(db, "users", user.uid));
      const name = String(profile.data()?.displayName || user.displayName || "").trim();
      await f.addDoc(messagesFor(id), {
        senderId: user.uid,
        senderName: name.slice(0, 80) || "Connect Member",
        text,
        createdAt: f.serverTimestamp(),
      });
    },
    async setJoined(uid, id, shouldJoin) {
      const activity = f.doc(activities, id);
      const membership = memberRef(uid, id);
      return f.runTransaction(db, async transaction => {
        const current = await transaction.get(activity);
        const member = await transaction.get(membership);
        if (!current.exists()) throw new Error("This activity is no longer available.");
        const plan = current.data();
        if (member.exists() === shouldJoin) return plan.joinedCount ?? 1;
        if (plan.organizerId === uid) throw new Error("You are hosting this activity.");
        const date = startDate(plan);
        if (shouldJoin && date && date < today()) throw new Error("This activity has already passed.");
        if (shouldJoin && openSpots(plan) === 0) throw new Error("This activity is full.");
        const joinedCount = Math.max(1, (plan.joinedCount ?? 1) + (shouldJoin ? 1 : -1));
        if (shouldJoin) transaction.set(membership, { activityId: id, joinedAt: f.serverTimestamp() });
        else transaction.delete(membership);
        transaction.update(activity, { joinedCount, updatedAt: f.serverTimestamp() });
        return joinedCount;
      });
    },
    async publish(user, details) {
      const profile = await f.getDoc(f.doc(db, "users", user.uid));
      const organizerName = String(profile.data()?.displayName || user.displayName || "Connect Member").trim().slice(0, 80);
      const activity = f.doc(activities);
      const batch = f.writeBatch(db);
      batch.set(activity, {
        ...details,
        organizerId: user.uid, organizerName, organizerRating: 0, isVerifiedOrganizer: false,
        joinedCount: 1, createdAt: f.serverTimestamp(), updatedAt: f.serverTimestamp(),
      });
      batch.set(memberRef(user.uid, activity.id), { activityId: activity.id, joinedAt: f.serverTimestamp() });
      await batch.commit();
      return activity.id;
    },
  };
}
