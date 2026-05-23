import React, { useState, useEffect, useMemo } from 'react';
import { 
  Link, 
  DownloadCloud, 
  AlertCircle, 
  Image as ImageIcon, 
  User, 
  Hash, 
  Layers, 
  Copy, 
  Check, 
  RefreshCw,
  FolderOpen,
  CheckSquare,
  Square,
  Search,
  SlidersHorizontal,
  X
} from 'lucide-react';
import './index.css';

function App() {
  const [url, setUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [models, setModels] = useState([]);
  const [copiedIndex, setCopiedIndex] = useState(null);
  
  // Selection & Filtering states
  const [selectedIndices, setSelectedIndices] = useState(new Set());
  const [searchQuery, setSearchQuery] = useState('');
  
  // Dropdown & Capture modal states
  const [activeDropdownIndex, setActiveDropdownIndex] = useState(null);
  const [helpModalFormat, setHelpModalFormat] = useState(null);
  const [activeCapturingFormat, setActiveCapturingFormat] = useState(null);
  const [captureStep, setCaptureStep] = useState(0);
  const captureSteps = [
    "Spawning Chromium session in background...",
    "Injecting user authentication credentials...",
    "Locating download controls on model dashboard...",
    "Requesting server-side 3D format compilation...",
    "Intercepting raw format asset payload...",
    "Caching compiled asset to local storage..."
  ];
  
  // Custom multi-step terminal loading simulation
  const [loadingStep, setLoadingStep] = useState(0);
  const loadingSteps = [
    "Spawning headless browser context...",
    "Navigating to workspace and bypassing security...",
    "Analyzing Three.js and WebGL canvas pipelines...",
    "Intercepting model asset API handshakes...",
    "Parsing 3D meshes & resolving signature permissions..."
  ];

  useEffect(() => {
    let interval;
    if (isLoading) {
      setLoadingStep(0);
      interval = setInterval(() => {
        setLoadingStep((prev) => {
          if (prev < loadingSteps.length - 1) {
            return prev + 1;
          }
          return prev;
        });
      }, 3500);
    } else {
      setLoadingStep(0);
    }
    return () => clearInterval(interval);
  }, [isLoading]);

  // Dynamic background formats poller
  useEffect(() => {
    if (models.length === 0) return;

    const controller = new AbortController();
    const interval = setInterval(async () => {
      try {
        const promises = models.map(async (model) => {
          const res = await fetch('http://localhost:5000/api/check_formats', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ task_id: model.id }),
            signal: controller.signal
          });
          if (res.ok) {
            const data = await res.json();
            if (data.success) {
              return { id: model.id, formats: data.formats };
            }
          }
          return { id: model.id, formats: model.formats };
        });

        const results = await Promise.all(promises);
        
        setModels((prevModels) => {
          let hasChanges = false;
          const nextModels = prevModels.map((m) => {
            const result = results.find((r) => r.id === m.id);
            if (!result) return m;
            
            const oldFormats = m.formats || {};
            const newFormats = result.formats || {};
            const keys = ['glb', 'fbx', 'obj', 'usdz', 'stl', 'blend', '3mf', 'dxf'];
            let formatsChanged = false;
            for (const k of keys) {
              if (oldFormats[k] !== newFormats[k]) {
                formatsChanged = true;
                break;
              }
            }
            if (formatsChanged) {
              hasChanges = true;
              return { ...m, formats: result.formats };
            }
            return m;
          });
          
          return hasChanges ? nextModels : prevModels;
        });
      } catch (err) {
        // Ignore aborted or network errors
      }
    }, 4000);

    return () => {
      clearInterval(interval);
      controller.abort();
    };
  }, [models.length]);

  const handleDownload = async () => {
    if (!url) return;
    setIsLoading(true);
    setErrorMsg('');
    setModels([]);
    setSelectedIndices(new Set());

    try {
      const response = await fetch('http://localhost:5000/api/scrape', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ url })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to extract the 3D models.');
      }

      setModels(data.models || []);
      
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRequestFormat = async (model, fmt) => {
    setActiveCapturingFormat({ id: model.id, format: fmt });
    setCaptureStep(0);
    
    // Animate the capture steps
    const stepInterval = setInterval(() => {
      setCaptureStep((prev) => {
        if (prev < captureSteps.length - 1) {
          return prev + 1;
        }
        return prev;
      });
    }, 2800);
    
    try {
      const sourceUrl = url || model.url;
      const response = await fetch('http://localhost:5000/api/request_format', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          url: sourceUrl,
          task_id: model.id,
          format: fmt
        })
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || `Failed to dynamically capture ${fmt} format.`);
      }
      
      // Update model formats inside models state
      setModels((prevModels) => {
        return prevModels.map((m) => {
          if (m.id === model.id) {
            return {
              ...m,
              formats: {
                ...m.formats,
                [fmt]: data.url
              }
            };
          }
          return m;
        });
      });
      
      // Automatically download it!
      window.open(data.url, '_blank');
      
    } catch (err) {
      console.warn("Dynamic capture failed:", err);
      // Fallback: show manual capture instructions modal
      setHelpModalFormat(fmt);
    } finally {
      clearInterval(stepInterval);
      setActiveCapturingFormat(null);
      setCaptureStep(0);
    }
  };

  const copyToClipboard = (link, idx) => {
    navigator.clipboard.writeText(link);
    setCopiedIndex(idx);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  // Toggle selection for a single model
  const toggleSelection = (idx) => {
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) {
        next.delete(idx);
      } else {
        next.add(idx);
      }
      return next;
    });
  };

  // Select all currently visible models (after search filtering)
  const selectAllVisible = (visibleModels) => {
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      visibleModels.forEach((m) => next.add(m.originalIndex));
      return next;
    });
  };

  // Deselect all currently visible models
  const deselectAllVisible = (visibleModels) => {
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      visibleModels.forEach((m) => next.delete(m.originalIndex));
      return next;
    });
  };

  // Batch download selected models
  const handleBatchDownload = () => {
    if (selectedIndices.size === 0) return;
    
    // Open all selected URLs in new tabs to trigger browser download
    selectedIndices.forEach((idx) => {
      const model = models[idx];
      if (model && model.url) {
        // We use a small delay to avoid browser popup blockers blocking multiple tabs
        setTimeout(() => {
          window.open(model.url, '_blank');
        }, 100);
      }
    });
  };

  // Map models with their original indices so search filtering doesn't break selection mapping
  const mappedModels = useMemo(() => {
    return models.map((model, idx) => ({
      ...model,
      originalIndex: idx
    }));
  }, [models]);

  // Filter models based on search query
  const filteredModels = useMemo(() => {
    if (!searchQuery.trim()) return mappedModels;
    const query = searchQuery.toLowerCase();
    return mappedModels.filter((model) => 
      (model.prompt && model.prompt.toLowerCase().includes(query)) ||
      (model.author && model.author.toLowerCase().includes(query))
    );
  }, [mappedModels, searchQuery]);

  return (
    <div style={{ maxWidth: '1000px', margin: '0 auto', padding: '2rem' }}>
      
      {/* Decorative Brand Header */}
      <header className="text-center" style={{ marginBottom: '3.5rem', marginTop: '2rem' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(124,58,237,0.1)', padding: '0.75rem', borderRadius: '50%', marginBottom: '1rem', border: '1px solid rgba(124,58,237,0.2)' }}>
          <Layers size={36} color="var(--primary-color)" style={{ animation: 'spin 10s linear infinite' }} />
        </div>
        <h1 className="text-gradient" style={{ fontSize: '3.5rem', marginBottom: '0.5rem', letterSpacing: '-0.03em' }}>
          Meshy <span className="text-gradient-accent">Direct</span> glb
        </h1>
        <p className="muted" style={{ fontSize: '1.2rem', maxWidth: '600px', margin: '0 auto' }}>
          Extract high-fidelity GLB models, prompts, and scene textures directly from any Meshy.ai link.
        </p>
      </header>

      <div className="glass-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            Workspace Input
          </h2>
          <span style={{ fontSize: '0.8rem', color: 'var(--success-color)', background: 'rgba(16,185,129,0.1)', padding: '0.2rem 0.6rem', borderRadius: '20px', border: '1px solid rgba(16,185,129,0.2)', fontWeight: 500 }}>
            Scraper Active
          </span>
        </div>
        
        <div className="flex-col">
          <div style={{ position: 'relative' }}>
            <Link size={20} style={{ position: 'absolute', left: '1.25rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input 
              type="url" 
              className="input-field" 
              style={{ paddingLeft: '3rem', fontSize: '1.05rem' }}
              placeholder="https://www.meshy.ai/3d-models/... or workspace link"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              disabled={isLoading}
            />
          </div>
          
          <button className="btn" style={{ fontSize: '1.05rem', padding: '1rem 2rem' }} onClick={handleDownload} disabled={!url || isLoading}>
            {isLoading ? (
              <>
                <RefreshCw size={18} style={{ animation: 'spin 1.5s linear infinite' }} />
                <span>Running Extraction...</span>
              </>
            ) : (
              <>
                <DownloadCloud size={20} />
                <span>Extract Models</span>
              </>
            )}
          </button>
        </div>

        {/* Premium Terminal Loading state */}
        {isLoading && (
          <div style={{ marginTop: '2.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', fontSize: '0.9rem' }}>
              <span className="muted">System Execution Logs:</span>
              <span style={{ color: 'var(--primary-color)', fontWeight: 600 }}>Please keep the browser window visible</span>
            </div>
            
            <div className="status-terminal">
              {loadingSteps.map((step, idx) => {
                let statusClass = "";
                if (idx < loadingStep) statusClass = "status-line active";
                else if (idx === loadingStep) statusClass = "status-line active";
                else statusClass = "status-line";

                return (
                  <div key={idx} className={statusClass}>
                    <div className="status-indicator"></div>
                    <span>{idx < loadingStep ? "✓" : idx === loadingStep ? "➜" : "◦"} {step}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {errorMsg && (
          <div style={{ borderColor: 'var(--accent-color)', backgroundColor: 'rgba(244, 63, 94, 0.08)', border: '1px solid rgba(244, 63, 94, 0.2)', borderRadius: 'var(--radius-md)', padding: '1.25rem', marginTop: '2rem' }}>
            <div className="flex-row" style={{ alignItems: 'flex-start' }}>
              <AlertCircle color="var(--accent-color)" style={{ marginTop: '2px', flexShrink: 0 }} />
              <div>
                <h5 style={{ color: 'var(--accent-color)', fontWeight: 600, marginBottom: '0.25rem' }}>Scraping Session Interrupted</h5>
                <p style={{ color: 'var(--text-dimmed)', fontSize: '0.95rem' }}>{errorMsg}</p>
              </div>
            </div>
          </div>
        )}

        {/* Empty State */}
        {!isLoading && models.length === 0 && !errorMsg && (
          <div style={{ marginTop: '3rem', borderTop: '1px solid var(--panel-border)', paddingTop: '2.5rem' }}>
            <h4 style={{ fontSize: '1.1rem', marginBottom: '1.25rem', fontWeight: 600, color: 'var(--text-main)' }}>
              How it works
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.5rem' }}>
              <div style={{ padding: '1.25rem', background: 'rgba(255,255,255,0.01)', border: '1px solid var(--panel-border)', borderRadius: 'var(--radius-md)' }}>
                <div style={{ color: 'var(--primary-color)', fontWeight: 'bold', fontSize: '1.5rem', marginBottom: '0.5rem' }}>01</div>
                <h5 style={{ fontWeight: 600, marginBottom: '0.25rem' }}>Paste Meshy Link</h5>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Paste any public model detail URL or your private workspace dashboard.</p>
              </div>
              
              <div style={{ padding: '1.25rem', background: 'rgba(255,255,255,0.01)', border: '1px solid var(--panel-border)', borderRadius: 'var(--radius-md)' }}>
                <div style={{ color: 'var(--primary-color)', fontWeight: 'bold', fontSize: '1.5rem', marginBottom: '0.5rem' }}>02</div>
                <h5 style={{ fontWeight: 600, marginBottom: '0.25rem' }}>Bypass Formats</h5>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Our engine intercepts backend payload API tokens, fetching high-quality `.glb` assets.</p>
              </div>

              <div style={{ padding: '1.25rem', background: 'rgba(255,255,255,0.01)', border: '1px solid var(--panel-border)', borderRadius: 'var(--radius-md)' }}>
                <div style={{ color: 'var(--primary-color)', fontWeight: 'bold', fontSize: '1.5rem', marginBottom: '0.5rem' }}>03</div>
                <h5 style={{ fontWeight: 600, marginBottom: '0.25rem' }}>Download directly</h5>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Get direct, fully-authenticated download vectors for the extracted GLBs immediately.</p>
              </div>
            </div>
          </div>
        )}

        {/* Results grid */}
        {!isLoading && models.length > 0 && (
          <div style={{ marginTop: '3rem', paddingTop: '2.5rem', borderTop: '1px solid var(--panel-border)' }}>
            
            {/* Header and Controls */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', marginBottom: '2rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <h4 style={{ color: 'var(--text-main)', fontSize: '1.6rem', fontWeight: 700 }}>Extracted Assets</h4>
                  <p className="muted" style={{ fontSize: '0.9rem', marginTop: '0.25rem' }}>Ready to download in premium high-quality mesh formats.</p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-muted)', fontSize: '0.9rem', background: 'rgba(255,255,255,0.02)', padding: '0.4rem 0.8rem', borderRadius: '20px', border: '1px solid var(--panel-border)' }}>
                  <FolderOpen size={16} /> <span>{models.length} item(s) found</span>
                </div>
              </div>

              {/* Filtering & Bulk Action Panel */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between' }}>
                
                {/* Search input */}
                <div style={{ position: 'relative', flexGrow: 1, maxWidth: '400px' }}>
                  <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input 
                    type="text" 
                    className="input-field" 
                    style={{ paddingLeft: '2.25rem', paddingRight: '2.25rem', paddingTop: '0.6rem', paddingBottom: '0.6rem', fontSize: '0.9rem', borderRadius: 'var(--radius-sm)' }}
                    placeholder="Search by prompt or author..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  {searchQuery && (
                    <button 
                      onClick={() => setSearchQuery('')}
                      style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {/* Bulk operations */}
                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <button 
                    className="btn btn-secondary" 
                    style={{ padding: '0.5rem 1rem', fontSize: '0.85rem', borderRadius: 'var(--radius-sm)' }}
                    onClick={() => selectAllVisible(filteredModels)}
                  >
                    Select All Visible
                  </button>
                  
                  <button 
                    className="btn btn-secondary" 
                    style={{ padding: '0.5rem 1rem', fontSize: '0.85rem', borderRadius: 'var(--radius-sm)' }}
                    onClick={() => deselectAllVisible(filteredModels)}
                    disabled={selectedIndices.size === 0}
                  >
                    Clear Selection
                  </button>

                  <button 
                    className="btn" 
                    style={{ padding: '0.5rem 1.25rem', fontSize: '0.85rem', borderRadius: 'var(--radius-sm)' }}
                    onClick={handleBatchDownload}
                    disabled={selectedIndices.size === 0}
                  >
                    <DownloadCloud size={14} />
                    <span>Download Selected ({selectedIndices.size})</span>
                  </button>
                </div>

              </div>
            </div>
            
            {/* Grid of Models */}
            {filteredModels.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '4rem 2rem', border: '1px dashed var(--panel-border)', borderRadius: 'var(--radius-lg)' }}>
                <p className="muted" style={{ fontSize: '1.1rem' }}>No models match your search query.</p>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: '2rem' }}>
                {filteredModels.map((model) => {
                  let extBadge = "3D ASSET";
                  let badgeStyle = { color: 'var(--primary-color)', background: 'rgba(124,58,237,0.1)', border: '1px solid rgba(124,58,237,0.2)' };

                  const isSelected = selectedIndices.has(model.originalIndex);

                  return (
                    <div 
                      key={model.originalIndex} 
                      className="model-card" 
                      style={{ 
                        border: isSelected ? '2px solid var(--primary-color)' : '1px solid var(--panel-border)',
                        background: isSelected ? 'rgba(124, 58, 237, 0.05)' : 'rgba(10, 11, 22, 0.6)',
                        cursor: 'pointer'
                      }}
                      onClick={() => toggleSelection(model.originalIndex)}
                    >
                      
                      {/* Image thumbnail zoom-hover effect */}
                      <div className="model-card-image-container">
                        {model.thumbnail ? (
                          <img src={model.thumbnail} alt={model.prompt} className="model-card-image" />
                        ) : (
                          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                            <ImageIcon size={44} opacity={0.3} />
                          </div>
                        )}
                        
                        {/* Top-left Select Checkbox (Lucide icons) */}
                        <div 
                          style={{ 
                            position: 'absolute', 
                            top: '1rem', 
                            left: '1rem', 
                            background: 'rgba(3, 4, 8, 0.65)', 
                            borderRadius: '6px', 
                            padding: '0.25rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            zIndex: 2,
                            boxShadow: '0 4px 10px rgba(0,0,0,0.5)',
                            border: '1px solid rgba(255,255,255,0.05)'
                          }}
                        >
                          {isSelected ? (
                            <CheckSquare size={20} color="var(--primary-color)" />
                          ) : (
                            <Square size={20} color="var(--text-muted)" />
                          )}
                        </div>

                        {/* Top-right Format badge */}
                        <span style={{ position: 'absolute', top: '1rem', right: '1rem', fontSize: '0.75rem', fontWeight: 700, padding: '0.25rem 0.6rem', borderRadius: '4px', ...badgeStyle, zIndex: 2 }}>
                          {extBadge}
                        </span>
                      </div>
                      
                      {/* Content Section */}
                      <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem', flexGrow: 1 }}>
                        
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start' }}>
                            <Hash size={16} color="var(--primary-color)" style={{ flexShrink: 0, marginTop: '5px' }} />
                            <span style={{ fontWeight: 700, fontSize: '1.15rem', color: '#fff', lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                              {model.prompt || 'Raw Intercepted Model'}
                            </span>
                          </div>
                          
                          <div style={{ display: 'flex', gap: '0.4rem', color: 'var(--text-muted)', fontSize: '0.85rem', alignItems: 'center', marginTop: '0.25rem' }}>
                            <User size={14} /> <span>By {model.author || 'Unknown'}</span>
                          </div>
                        </div>

                        {/* 3D Format Download Grid */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginTop: '0.25rem' }}>
                          <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span>Available Formats:</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <span style={{ fontSize: '0.65rem', textTransform: 'none', color: 'var(--text-muted)', fontWeight: 500 }}>(green is ready)</span>
                              <button 
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  try {
                                    const res = await fetch('http://localhost:5000/api/check_formats', {
                                      method: 'POST',
                                      headers: {
                                        'Content-Type': 'application/json'
                                      },
                                      body: JSON.stringify({ task_id: model.id })
                                    });
                                    if (res.ok) {
                                      const data = await res.json();
                                      if (data.success) {
                                        setModels((prevModels) => prevModels.map((m) => {
                                          if (m.id === model.id) {
                                            return { ...m, formats: data.formats };
                                          }
                                          return m;
                                        }));
                                      }
                                    }
                                  } catch (err) {
                                    console.error("Manual refresh failed:", err);
                                  }
                                }}
                                style={{ background: 'none', border: 'none', padding: 0, margin: 0, color: 'var(--primary-color)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                                title="Refresh status"
                              >
                                <RefreshCw size={12} />
                              </button>
                            </div>
                          </span>
                          
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.5rem' }}>
                            {['glb', 'fbx', 'obj', 'usdz', 'stl', 'blend', '3mf', 'dxf'].map((fmt) => {
                              const localUrl = model.formats ? model.formats[fmt] : (fmt === 'glb' ? model.url : null);
                              const isAvailable = !!localUrl;
                              const isFbx = fmt === 'fbx';
                              
                              let borderStyle = '1px solid rgba(255,255,255,0.05)';
                              let bgStyle = 'rgba(255,255,255,0.01)';
                              let colorStyle = 'rgba(255, 255, 255, 0.35)';
                              
                              if (isAvailable) {
                                if (isFbx) {
                                  // Ready FBX: Glowing Purple style!
                                  borderStyle = '1px solid var(--primary-color)';
                                  bgStyle = 'rgba(124, 58, 237, 0.12)';
                                  colorStyle = 'var(--primary-color)';
                                } else {
                                  // Ready standard: Green style
                                  borderStyle = '1px solid rgba(16, 185, 129, 0.3)';
                                  bgStyle = 'rgba(16, 185, 129, 0.08)';
                                  colorStyle = '#10B981';
                                }
                              } else {
                                if (isFbx) {
                                  // Offline FBX: Recommended Purple Outline!
                                  borderStyle = '1px solid rgba(124, 58, 237, 0.35)';
                                  bgStyle = 'rgba(124, 58, 237, 0.03)';
                                  colorStyle = 'rgba(255, 255, 255, 0.7)';
                                }
                              }
                              
                              return (
                                <button
                                  key={fmt}
                                  className="btn"
                                  style={{
                                    padding: '0.4rem 0.25rem',
                                    fontSize: '0.75rem',
                                    fontWeight: 700,
                                    textTransform: 'uppercase',
                                    borderRadius: '6px',
                                    border: borderStyle,
                                    background: bgStyle,
                                    color: colorStyle,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: '0.2rem',
                                    minHeight: '44px',
                                    cursor: 'pointer',
                                    transition: 'all 0.2s ease',
                                    boxShadow: 'none'
                                  }}
                                  title={isAvailable ? `${fmt.toUpperCase()} is Ready for Direct Download` : `Click to dynamically compile/capture ${fmt.toUpperCase()}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (isAvailable) {
                                      window.open(localUrl, '_blank');
                                    } else {
                                      handleRequestFormat(model, fmt);
                                    }
                                  }}
                                  onMouseEnter={(e) => {
                                    if (isFbx) {
                                      e.currentTarget.style.border = '1px solid var(--primary-color)';
                                      e.currentTarget.style.background = 'rgba(124, 58, 237, 0.2)';
                                      if (!isAvailable) e.currentTarget.style.color = '#fff';
                                    } else {
                                      e.currentTarget.style.border = isAvailable ? '1px solid #10B981' : '1px solid rgba(255,255,255,0.15)';
                                      e.currentTarget.style.background = isAvailable ? 'rgba(16, 185, 129, 0.15)' : 'rgba(255,255,255,0.06)';
                                      if (!isAvailable) e.currentTarget.style.color = 'var(--text-main)';
                                    }
                                  }}
                                  onMouseLeave={(e) => {
                                    e.currentTarget.style.border = borderStyle;
                                    e.currentTarget.style.background = bgStyle;
                                    e.currentTarget.style.color = colorStyle;
                                  }}
                                >
                                  <span>{isFbx ? "★ fbx" : fmt}</span>
                                  {isAvailable ? (
                                    <span style={{ fontSize: '0.6rem', color: isFbx ? 'var(--primary-color)' : 'var(--success-color)', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '1px' }}>
                                      ● ready
                                    </span>
                                  ) : (
                                    <span style={{ fontSize: '0.55rem', opacity: 0.7, color: isFbx ? 'var(--primary-color)' : 'rgba(255,255,255,0.35)', fontWeight: 500 }}>
                                      {isFbx ? "star" : "offline"}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Footer Actions */}
                        <div 
                          style={{ marginTop: 'auto', display: 'flex', gap: '0.75rem', borderTop: '1px solid var(--panel-border)', paddingTop: '1.25rem' }}
                          onClick={(e) => e.stopPropagation()} // Prevent clicking footer buttons from toggling selection
                        >
                          
                          {/* Copy URL Button */}
                          <button 
                            className="btn btn-secondary" 
                            style={{ padding: '0.65rem', flexShrink: 0 }}
                            title="Copy direct download link"
                            onClick={() => copyToClipboard(model.url, model.originalIndex)}
                          >
                            {copiedIndex === model.originalIndex ? <Check size={16} color="var(--success-color)" /> : <Copy size={16} />}
                          </button>
                          
                          {/* Download All Ready Button */}
                          <button 
                            className="btn" 
                            style={{ 
                              flexGrow: 1, 
                              padding: '0.65rem 1.25rem', 
                              fontSize: '0.9rem', 
                              display: 'flex', 
                              justifyContent: 'center', 
                              alignItems: 'center', 
                              gap: '0.5rem',
                              background: 'var(--primary-color)'
                            }}
                            onClick={() => {
                              // Find all formats that are ready
                              const readyUrls = [];
                              if (model.url) readyUrls.push(model.url);
                              if (model.formats) {
                                Object.keys(model.formats).forEach((k) => {
                                  if (model.formats[k] && model.formats[k] !== model.url) {
                                    readyUrls.push(model.formats[k]);
                                  }
                                });
                              }
                              // Trigger download for each ready format
                              readyUrls.forEach((u, idx) => {
                                setTimeout(() => {
                                  window.open(u, '_blank');
                                }, idx * 250); // delay to prevent popup blocking
                              });
                            }}
                          >
                            <DownloadCloud size={16} />
                            <span>Download All Ready</span>
                          </button>
                          
                        </div>
                        
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Interactive Glassmorphic Help Capture Modal */}
      {helpModalFormat && (
        <div 
          style={{ 
            position: 'fixed', 
            top: 0, 
            left: 0, 
            width: '100vw', 
            height: '100vh', 
            background: 'rgba(3, 4, 8, 0.85)', 
            backdropFilter: 'blur(12px)', 
            zIndex: 9999, 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center',
            padding: '1.5rem'
          }}
          onClick={() => setHelpModalFormat(null)}
        >
          <div 
            className="glass-panel" 
            style={{ 
              maxWidth: '500px', 
              width: '100%', 
              padding: '2.5rem', 
              border: '1px solid rgba(255,255,255,0.08)',
              boxShadow: '0 20px 50px rgba(0,0,0,0.9)',
              position: 'relative'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button 
              style={{ position: 'absolute', top: '1.5rem', right: '1.5rem', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              onClick={() => setHelpModalFormat(null)}
            >
              <X size={20} />
            </button>
            
            <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(236,72,153,0.1)', padding: '0.75rem', borderRadius: '50%', marginBottom: '1.25rem', border: '1px solid rgba(236,72,153,0.2)' }}>
              <SlidersHorizontal size={28} color="var(--accent-color)" />
            </div>
            
            <h3 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '0.75rem', color: '#fff' }}>
              Capture <span style={{ textTransform: 'uppercase', color: 'var(--accent-color)' }}>{helpModalFormat}</span> Format
            </h3>
            
            <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', lineHeight: 1.5, marginBottom: '1.5rem' }}>
              This format is generated dynamically on the Meshy side. To capture and download this format, follow these simple steps:
            </p>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', textAlign: 'left', marginBottom: '2rem' }}>
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <div style={{ width: '24px', height: '24px', borderRadius: '50%', background: 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem', fontWeight: 700, flexShrink: 0 }}>1</div>
                <p style={{ fontSize: '0.9rem', color: 'var(--text-dimmed)' }}>Keep your scraping browser window visible.</p>
              </div>
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <div style={{ width: '24px', height: '24px', borderRadius: '50%', background: 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem', fontWeight: 700, flexShrink: 0 }}>2</div>
                <p style={{ fontSize: '0.9rem', color: 'var(--text-dimmed)' }}>Inside the Meshy interface, click <strong>Download</strong> and select <strong style={{ textTransform: 'uppercase' }}>{helpModalFormat}</strong>.</p>
              </div>
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <div style={{ width: '24px', height: '24px', borderRadius: '50%', background: 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem', fontWeight: 700, flexShrink: 0 }}>3</div>
                <p style={{ fontSize: '0.9rem', color: 'var(--text-dimmed)' }}>Click the official <strong>Download</strong> button inside Meshy to start the generation.</p>
              </div>
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <div style={{ width: '24px', height: '24px', borderRadius: '50%', background: 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem', fontWeight: 700, flexShrink: 0 }}>4</div>
                <p style={{ fontSize: '0.9rem', color: 'var(--text-dimmed)' }}>Our backend will automatically intercept the format download, cache it, and show it as <span style={{ color: 'var(--success-color)', fontWeight: 600 }}>✓ Ready</span> in this list!</p>
              </div>
            </div>
            
            <button 
              className="btn" 
              style={{ width: '100%', padding: '0.85rem' }} 
              onClick={() => setHelpModalFormat(null)}
            >
              Got it, keep browser open!
            </button>
          </div>
        </div>
      )}

      {/* Dynamic Capture Glassmorphic Modal */}
      {activeCapturingFormat && (
        <div 
          style={{ 
            position: 'fixed', 
            top: 0, 
            left: 0, 
            width: '100vw', 
            height: '100vh', 
            background: 'rgba(3, 4, 8, 0.9)', 
            backdropFilter: 'blur(16px)', 
            zIndex: 9999, 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center',
            padding: '1.5rem'
          }}
        >
          <div 
            className="glass-panel" 
            style={{ 
              maxWidth: '520px', 
              width: '100%', 
              padding: '2.5rem', 
              border: '1px solid rgba(255,255,255,0.08)',
              boxShadow: '0 25px 60px rgba(0,0,0,0.95)',
              textAlign: 'center'
            }}
          >
            <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(124,58,237,0.1)', padding: '1rem', borderRadius: '50%', marginBottom: '1.5rem', border: '1px solid rgba(124,58,237,0.2)' }}>
              <RefreshCw size={36} color="var(--primary-color)" style={{ animation: 'spin 2s linear infinite' }} />
            </div>
            
            <h3 style={{ fontSize: '1.6rem', fontWeight: 700, marginBottom: '0.5rem', color: '#fff' }}>
              Dynamic Format Capture
            </h3>
            
            <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', marginBottom: '2rem' }}>
              Compiling and capturing <span style={{ textTransform: 'uppercase', color: 'var(--primary-color)', fontWeight: 700 }}>{activeCapturingFormat.format}</span> asset in background...
            </p>

            <div style={{ marginTop: '1.5rem', textAlign: 'left' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', fontSize: '0.85rem' }}>
                <span className="muted">Background Scraper Pipeline:</span>
                <span style={{ color: 'var(--primary-color)', fontWeight: 600 }}>Interceptors Active</span>
              </div>
              
              <div className="status-terminal" style={{ maxHeight: '200px', overflowY: 'auto' }}>
                {captureSteps.map((step, idx) => {
                  let statusClass = "";
                  if (idx < captureStep) statusClass = "status-line active";
                  else if (idx === captureStep) statusClass = "status-line active";
                  else statusClass = "status-line";

                  return (
                    <div key={idx} className={statusClass}>
                      <div className="status-indicator"></div>
                      <span>{idx < captureStep ? "✓" : idx === captureStep ? "➜" : "◦"} {step}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default App;
