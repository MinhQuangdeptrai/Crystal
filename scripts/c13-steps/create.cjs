module.exports = async ({ wait, click, pick, info, root, fs, path }) => {
  await click('create');
  await pick('Probe');
  await wait(1200);
  return { sketch: fs.readFileSync(path.join(root, 'Probe/Probe.ino'), 'utf8'), ...(await info()) };
};
