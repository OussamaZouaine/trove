import { drizzle } from "drizzle-orm/node-postgres";
// biome-ignore lint/style/noNonNullAssertion: <just use it for now>
export const db = drizzle(process.env.DATABASE_URL!);
