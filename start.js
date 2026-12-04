// Lanzador de conveniencia: arranca los 4 servicios separados en sus propios procesos y sirve el portal de accesos
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const services = [
  { name: 'chatbot', script: path.join(__dirname, 'chatbot', 'server.js') },
  { name: 'contratista', script: path.join(__dirname, 'contratista', 'server.js') },
  { name: 'tecnico', script: path.join(__dirname, 'tecnico', 'server.js') },
  { name: 'seguimiento', script: path.join(__dirname, 'seguimiento', 'server.js') },
];

const procs = services.map((s) => {
  const child = spawn(process.execPath, [s.script], { stdio: 'inherit', env: process.env });
  child.on('exit', (code) => {
    if (code) console.error(`[${s.name}] salió con código ${code}`);
  });
  return child;
});

function stopAll() {
  procs.forEach((p) => { try { p.kill(); } catch {} });
  process.exit(0);
}
process.on('SIGINT', stopAll);
process.on('SIGTERM', stopAll);

http.createServer((req, res) => {
  if (req.url === '/' || req.url === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(fs.readFileSync(path.join(__dirname, 'public', 'index.html')));
  }
  res.writeHead(404);
  res.end('No encontrado');
}).listen(PORT, () => console.log(`Portal Agenda Pluz en http://localhost:${PORT}`));
