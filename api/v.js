import { V } from './_shell.js';

// The live version, so open apps can tell when there's a newer one.
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ v: V }));
}
