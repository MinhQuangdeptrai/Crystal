module.exports = async ({ L, root, fs, path }) => {
  return {
    output: (await L('.part.panel').innerText()).slice(-380),
    file: fs.readFileSync(path.join(root, 'Probe/Probe.ino'), 'utf8'),
  };
};
