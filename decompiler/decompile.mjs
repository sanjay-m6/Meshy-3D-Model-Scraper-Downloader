import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import createModule from './mesh_loader.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Replicate signature algorithm a(e, t)
function generateSignature(hostname, timestamp) {
  const inner = (str, key) => {
    let r = 14695981039346656037n; // FNV-1a 64-bit offset basis
    const prime = 1099511628211n;   // FNV-1a 64-bit prime
    const mask = 0xFFFFFFFFFFFFFFFFn;
    
    // Hash key first
    for (let i = 0; i < key.length; i++) {
      r ^= BigInt(key.charCodeAt(i));
      r = (r * prime) & mask;
    }
    
    // Hash string next
    for (let i = 0; i < str.length; i++) {
      r ^= BigInt(str.charCodeAt(i));
      r = (r * prime) & mask;
    }
    
    // MurmurHash3 finalizer mix steps
    r ^= r >> 33n;
    r = (r * 0xff51afd7ed558ccdn) & mask;
    r ^= r >> 33n;
    r = (r * 0xc4ceb9fe1a85ec53n) & mask;
    r ^= r >> 33n;
    
    return r;
  };
  
  const val = inner(hostname + ":" + timestamp, "Meshy_Crypto_Key");
  return val.toString(16).padStart(16, "0");
}

async function decompile(inputFile, outputFile) {
  console.log(`[*] Loading WASM Decrypter...`);
  
  const Module = await createModule({
    locateFile: (filename) => {
      if (filename.endsWith('.wasm')) {
        return path.join(__dirname, 'mesh_loader.wasm');
      }
      return filename;
    }
  });

  const hostname = "localhost";
  const timestamp = Date.now();
  const signature = generateSignature(hostname, timestamp);

  console.log(`[*] Authorizing WASM with hostname: ${hostname}, timestamp: ${timestamp}, signature: ${signature}`);
  
  const isAuthorized = Module.authorize(hostname, timestamp, signature);
  if (!isAuthorized) {
    throw new Error("WASM Authorization failed!");
  }
  console.log("[+] WASM Authorized successfully!");

  console.log(`[*] Reading encrypted file: ${inputFile}`);
  const fileData = fs.readFileSync(inputFile);
  const uint8Data = new Uint8Array(fileData);

  console.log(`[*] Decrypting mesh and extracting textures...`);
  const result = Module.processMeshyFile(uint8Data);
  
  if (!result.success) {
    throw new Error(`Decryption failed: ${result.error || 'Unknown error'}`);
  }

  if (!result.data) {
    throw new Error("Decryption failed: No data returned from WASM");
  }

  // Extract the glb buffer from the WASM view
  const glbBuffer = Buffer.from(
    result.data.buffer,
    result.data.byteOffset,
    result.data.byteLength
  );

  console.log(`[+] Decryption successful! GLB size: ${glbBuffer.length} bytes`);
  
  fs.writeFileSync(outputFile, glbBuffer);
  console.log(`[+] Written decrypted GLB to: ${outputFile}`);
}

const args = process.argv.slice(2);
if (args.length < 2) {
  console.log("Usage: node decompile.mjs <input.meshy> <output.glb>");
  process.exit(1);
}

decompile(args[0], args[1]).catch(err => {
  console.error("[-] Error:", err.message);
  process.exit(1);
});
