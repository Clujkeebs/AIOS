const app = require('./app.cjs');
const port = Number(process.env.PORT ?? 8787);

app.listen(port, () => {
  console.log(`OmniClaw Nexus API listening on ${port}`);
});
