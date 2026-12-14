import { getDatabase } from "@netlify/database";
import { inbox } from "../../server/inbox.mjs";
let pool;
export default (req) => inbox(req, () => (pool ??= getDatabase().pool));
export const config = {
  path: "/api/inbox",
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
