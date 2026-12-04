import { migrate } from "../lib/db.mjs";
import { deliverMailJobs } from "../lib/mail.mjs";
await migrate();
async function run() {
  try {
    const result = await deliverMailJobs();
    if (!result.configured) console.log("E-mail aguardando configuração SMTP.");
    else if (result.sent) console.log(`${result.sent} e-mail(s) enviado(s).`);
  } catch {
    console.error("Falha no worker de e-mail.");
  }
}
await run();
setInterval(run, 60000);
