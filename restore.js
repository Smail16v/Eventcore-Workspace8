import fs from 'fs';
import path from 'path';

const text = fs.readFileSync('prompt.txt', 'utf-8');
const fileRegex = /=========================================\nFILE: (.*?)\n=========================================\n([\s\S]*?)(?=\n=========================================|$)/g;

let match;
while ((match = fileRegex.exec(text)) !== null) {
  const filePath = match[1].trim().replace(/\\/g, '/');
  const content = match[2].trim() + '\n';
  
  const fullPath = path.join(process.cwd(), filePath);
  const dir = path.dirname(fullPath);
  
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  
  fs.writeFileSync(fullPath, content);
  console.log(`Wrote ${filePath}`);
}
