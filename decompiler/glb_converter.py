import json
import struct
import sys
import os

def convert_glb_to_formats(glb_path, task_id, out_dir):
    print(f"[*] Starting local conversion for GLB: {glb_path}")
    try:
        if not os.path.exists(glb_path):
            print(f"[-] Input GLB not found: {glb_path}")
            return False
            
        with open(glb_path, 'rb') as f:
            data = f.read()
            
        if len(data) < 20:
            print("[-] File too small to be a valid GLB")
            return False
            
        magic, version, length = struct.unpack('<4sII', data[:12])
        if magic != b'glTF':
            print(f"[-] Invalid GLB magic header: {magic}")
            return False
            
        # Read Chunk 0 (JSON)
        chunk0_len, chunk0_type = struct.unpack('<II', data[12:20])
        if chunk0_type != 0x4e4f534a:
            print("[-] Chunk 0 is not JSON")
            return False
            
        json_bytes = data[20:20+chunk0_len]
        gltf = json.loads(json_bytes.decode('utf-8'))
        
        # Read Chunk 1 (BIN)
        bin_offset = 20 + chunk0_len
        if bin_offset >= len(data):
            print("[-] No binary chunk present in GLB")
            return False
            
        chunk1_len, chunk1_type = struct.unpack('<II', data[bin_offset:bin_offset+8])
        if chunk1_type != 0x004e4942:
            print("[-] Chunk 1 is not BIN")
            return False
            
        bin_data = data[bin_offset+8 : bin_offset+8+chunk1_len]
        
        # Resolve all primitives across all meshes
        vertices = []
        normals = []
        uvs = []
        faces = [] # list of tuples: (vert_indices, normal_indices, uv_indices)
        
        v_base = 0
        vn_base = 0
        vt_base = 0
        
        if 'meshes' not in gltf or not gltf['meshes']:
            print("[-] No meshes found in GLB JSON")
            return False
            
        for mesh in gltf['meshes']:
            if 'primitives' not in mesh:
                continue
                
            for primitive in mesh['primitives']:
                attributes = primitive['attributes']
                if 'POSITION' not in attributes:
                    continue
                    
                # Read POSITIONs
                pos_accessor = gltf['accessors'][attributes['POSITION']]
                pos_view = gltf['bufferViews'][pos_accessor['bufferView']]
                pos_offset = pos_view.get('byteOffset', 0) + pos_accessor.get('byteOffset', 0)
                pos_count = pos_accessor['count']
                
                for i in range(pos_count):
                    offset = pos_offset + i * 12
                    x, y, z = struct.unpack('<fff', bin_data[offset:offset+12])
                    vertices.append((x, y, z))
                    
                # Read NORMALs if available
                has_normals = 'NORMAL' in attributes
                prim_normals_count = 0
                if has_normals:
                    norm_accessor = gltf['accessors'][attributes['NORMAL']]
                    norm_view = gltf['bufferViews'][norm_accessor['bufferView']]
                    norm_offset = norm_view.get('byteOffset', 0) + norm_accessor.get('byteOffset', 0)
                    prim_normals_count = norm_accessor['count']
                    
                    for i in range(prim_normals_count):
                        offset = norm_offset + i * 12
                        nx, ny, nz = struct.unpack('<fff', bin_data[offset:offset+12])
                        normals.append((nx, ny, nz))
                        
                # Read TEXCOORDs if available
                has_uvs = 'TEXCOORD_0' in attributes
                prim_uvs_count = 0
                if has_uvs:
                    uv_accessor = gltf['accessors'][attributes['TEXCOORD_0']]
                    uv_view = gltf['bufferViews'][uv_accessor['bufferView']]
                    uv_offset = uv_view.get('byteOffset', 0) + uv_accessor.get('byteOffset', 0)
                    prim_uvs_count = uv_accessor['count']
                    
                    for i in range(prim_uvs_count):
                        offset = uv_offset + i * 8
                        u, v = struct.unpack('<ff', bin_data[offset:offset+8])
                        uvs.append((u, v))
                        
                # Read indices
                indices_accessor_idx = primitive.get('indices')
                indices = []
                if indices_accessor_idx is not None:
                    indices_accessor = gltf['accessors'][indices_accessor_idx]
                    ind_view = gltf['bufferViews'][indices_accessor['bufferView']]
                    ind_offset = ind_view.get('byteOffset', 0) + indices_accessor.get('byteOffset', 0)
                    ind_count = indices_accessor['count']
                    ind_type = indices_accessor['componentType']
                    
                    if ind_type == 5123: # UNSIGNED_SHORT
                        for i in range(ind_count):
                            offset = ind_offset + i * 2
                            idx = struct.unpack('<H', bin_data[offset:offset+2])[0]
                            indices.append(idx)
                    elif ind_type == 5125: # UNSIGNED_INT
                        for i in range(ind_count):
                            offset = ind_offset + i * 4
                            idx = struct.unpack('<I', bin_data[offset:offset+4])[0]
                            indices.append(idx)
                else:
                    indices = list(range(pos_count))
                    
                # Build faces mapping indices correctly using bases
                for i in range(0, len(indices), 3):
                    if i + 2 < len(indices):
                        i1, i2, i3 = indices[i], indices[i+1], indices[i+2]
                        
                        v1 = v_base + i1
                        v2 = v_base + i2
                        v3 = v_base + i3
                        
                        vn1 = vn_base + i1 if has_normals else None
                        vn2 = vn_base + i2 if has_normals else None
                        vn3 = vn_base + i3 if has_normals else None
                        
                        vt1 = vt_base + i1 if has_uvs else None
                        vt2 = vt_base + i2 if has_uvs else None
                        vt3 = vt_base + i3 if has_uvs else None
                        
                        faces.append(((v1, v2, v3), (vn1, vn2, vn3), (vt1, vt2, vt3)))
                        
                v_base += pos_count
                if has_normals:
                    vn_base += prim_normals_count
                if has_uvs:
                    vt_base += prim_uvs_count
                    
        # Write to OBJ format
        out_obj_path = os.path.join(out_dir, f"{task_id}.obj")
        with open(out_obj_path, 'w', buffering=1<<20) as out_f: # 1MB buffered I/O
            out_f.write("# Exported by Antigravity dynamic converter\n")
            
            # Write vertices in bulk
            v_lines = [f"v {x} {y} {z}\n" for x, y, z in vertices]
            out_f.write("".join(v_lines))
            v_lines = None
            
            # Write texture coordinates in bulk
            if uvs:
                uv_lines = [f"vt {u} {v}\n" for u, v in uvs]
                out_f.write("".join(uv_lines))
                uv_lines = None
                
            # Write normals in bulk
            if normals:
                n_lines = [f"vn {nx} {ny} {nz}\n" for nx, ny, nz in normals]
                out_f.write("".join(n_lines))
                n_lines = None
                
            # Write faces in chunks to prevent memory spikes but run at C speed
            face_lines = []
            for (v1, v2, v3), (vn1, vn2, vn3), (vt1, vt2, vt3) in faces:
                f1_str = f"{v1+1}"
                f2_str = f"{v2+1}"
                f3_str = f"{v3+1}"
                
                if vt1 is not None or vn1 is not None:
                    vt1_s = f"{vt1+1}" if vt1 is not None else ""
                    vt2_s = f"{vt2+1}" if vt2 is not None else ""
                    vt3_s = f"{vt3+1}" if vt3 is not None else ""
                    
                    vn1_s = f"{vn1+1}" if vn1 is not None else ""
                    vn2_s = f"{vn2+1}" if vn2 is not None else ""
                    vn3_s = f"{vn3+1}" if vn3 is not None else ""
                    
                    if vn1 is not None:
                        f1_str += f"/{vt1_s}/{vn1_s}"
                        f2_str += f"/{vt2_s}/{vn2_s}"
                        f3_str += f"/{vt3_s}/{vn3_s}"
                    else:
                        f1_str += f"/{vt1_s}"
                        f2_str += f"/{vt2_s}"
                        f3_str += f"/{vt3_s}"
                        
                face_lines.append(f"f {f1_str} {f2_str} {f3_str}\n")
                
                if len(face_lines) >= 50000:
                    out_f.write("".join(face_lines))
                    face_lines = []
                    
            if face_lines:
                out_f.write("".join(face_lines))
                
        print(f"[+] Successfully converted local OBJ: {out_obj_path}")
        
        # Write to binary STL format
        out_stl_path = os.path.join(out_dir, f"{task_id}.stl")
        with open(out_stl_path, 'wb') as out_f:
            out_f.write(b'\x00' * 80) # 80-byte empty header
            out_f.write(struct.pack('<I', len(faces)))
            
            stl_chunks = []
            for (v1, v2, v3), _, _ in faces:
                pos1 = vertices[v1]
                pos2 = vertices[v2]
                pos3 = vertices[v3]
                
                # Pack normal + 3 vertices + 2 attribute bytes (50 bytes per triangle) in a single pack call
                stl_chunks.append(struct.pack('<ffffffffffffH', 
                    0.0, 0.0, 0.0, 
                    pos1[0], pos1[1], pos1[2], 
                    pos2[0], pos2[1], pos2[2], 
                    pos3[0], pos3[1], pos3[2], 
                    0
                ))
                
                if len(stl_chunks) >= 50000:
                    out_f.write(b"".join(stl_chunks))
                    stl_chunks = []
                    
            if stl_chunks:
                out_f.write(b"".join(stl_chunks))
                
        print(f"[+] Successfully converted local STL: {out_stl_path}")
        return True
    except KeyError as ke:
        print(f"[-] KeyError during conversion (possibly Draco mesh compression or missing bufferView): {ke}")
        return False
    except Exception as e:
        print(f"[-] Offline conversion failed: {e}")
        return False

if __name__ == "__main__":
    if len(sys.argv) < 4:
        print("Usage: python glb_converter.py <glb_path> <task_id> <out_dir>")
        sys.exit(1)
        
    glb_path = sys.argv[1]
    task_id = sys.argv[2]
    out_dir = sys.argv[3]
    
    convert_glb_to_formats(glb_path, task_id, out_dir)
