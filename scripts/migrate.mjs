import { migrate } from "../lib/db.mjs";
await migrate();
console.log("Estrutura do banco atualizada.");
process.exit(0);
