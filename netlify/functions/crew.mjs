import { getDatabase } from "@netlify/database";
import { crewAPI } from "../../server/crew.mjs";
let pool;
export default (request) =>
  crewAPI(request, () => (pool ??= getDatabase().pool));
export const config = {
  path: "/api/crew",
  rateLimit: {
    windowSize: 60,
    windowLimit: 120,
    aggregateBy: ["ip", "domain"],
  },
};
