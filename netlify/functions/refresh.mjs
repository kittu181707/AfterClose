import { getPool, closePool } from "../../server/database.mjs";
import { scheduled } from "../../server/inbox.mjs";
export default async () => {
  try {
    await scheduled(getPool());
  } finally {
    await closePool();
  }
};
export const config = { schedule: "17 * * * *" };
