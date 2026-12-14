import { getDatabase } from "@netlify/database";
import { scheduled } from "../../server/inbox.mjs";
export default async () => {
  await scheduled(getDatabase().pool);
};
export const config = { schedule: "17 * * * *" };
