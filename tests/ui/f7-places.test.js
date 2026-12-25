// F7: highlight and card of every tour step at three window sizes (the rest is in f7.test.js).
const app = require('./harness.js'), { places } = require('./f7.test.js');

(async () => {
  await places({ width: 1440, height: 900 }, 'light');
  await places({ width: 1920, height: 1080 }, 'dark');
  await places({ width: 1024, height: 640 }, 'light');
  console.log('ok f7-places');
})().catch(app.die);
