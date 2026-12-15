import { getPool } from "../../server/database.mjs";
import { inbox } from "../../server/inbox.mjs";
export default (req) => inbox(req, getPool);
export const config = {
  path: "/api/inbox",
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
