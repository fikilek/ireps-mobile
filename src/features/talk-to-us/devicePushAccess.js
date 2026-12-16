import { doc, getDocFromServer } from "firebase/firestore";
import { auth, db } from "../../firebase";
import { isTalkToUsEnquiryId, TALK_TO_US_COLLECTION } from "./enquiries.mjs";

export async function canReadTalkToUsEnquiryFromServer(enquiryId, uid) {
  if (!uid || auth.currentUser?.uid !== uid || !isTalkToUsEnquiryId(enquiryId)) return false;
  let timeout;
  try {
    const snapshot = await Promise.race([
      getDocFromServer(doc(db, TALK_TO_US_COLLECTION, enquiryId)),
      new Promise(resolve => { timeout = setTimeout(resolve, 5000, null); }),
    ]);
    return Boolean(snapshot?.exists() && auth.currentUser?.uid === uid);
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}
