import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

const ADMIN_BARCODE = '7F9K3L2P8Q1R';
const ADMIN_SNACK_CODE = '4M8Z1T9Q2B7L';
const CLEAR_CART_CODE = 'VYMAZATKOSIK';
const CLEAR_CART_LABEL = 'VYMAZAT_KOSIK';
const ZAPLATIT_CODE = 'ZAPLATIT';

const normalizeScanValue = (value) => value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();

const Customer = () => {
  const [scanValue, setScanValue] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [lastScannedProduct, setLastScannedProduct] = useState(null);
  const [scanItems, setScanItems] = useState([]);
  const [showQRModal, setShowQRModal] = useState(false);
  const [currentQRData, setCurrentQRData] = useState(null);
  const scanInputRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const keepFocused = () => {
      scanInputRef.current?.focus();
    };

    keepFocused();
    const interval = setInterval(keepFocused, 750);

    return () => {
      clearInterval(interval);
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
    };
  }, []);

  const lookupProductByBarcode = async (barcode) => {
    const response = await axios.get(`http://localhost:3001/products/by-barcode/${encodeURIComponent(barcode)}`);
    return response.data;
  };

  const addScannedProduct = (product) => {
    setScanItems(currentItems => {
      const existingIndex = currentItems.findIndex(item => item.barcode === product.barcode);

      if (existingIndex >= 0) {
        return currentItems.map((item, index) => (
          index === existingIndex
            ? { ...item, quantity: item.quantity + 1 }
            : item
        ));
      }

      return [...currentItems, { ...product, quantity: 1 }];
    });
  };

  const [adminSnackMode, setAdminSnackMode] = useState(false);

  const handleBarcodeScan = async (event) => {
    if (event.key !== 'Enter') {
      return;
    }

    const barcode = scanValue.trim();
    const normalizedBarcode = normalizeScanValue(barcode);
    if (!barcode || loading) {
      return;
    }

    if (normalizedBarcode === CLEAR_CART_CODE) {
      setScanValue('');
      setScanItems([]);
      setLastScannedProduct(null);
      setMessage('Kosik byl vymazan.');
      requestAnimationFrame(() => scanInputRef.current?.focus());
      return;
    }

    if (normalizedBarcode === ADMIN_BARCODE) {
      setScanValue('');
      setMessage('Admin mode unlocked.');
      setTimeout(() => navigate('/products'), 150);
      return;
    }

    // Enter Admin-Snack mode
    if (normalizedBarcode === ADMIN_SNACK_CODE) {
      setScanValue('');
      setAdminSnackMode(currentMode => {
        const nextMode = !currentMode;
        setMessage(nextMode ? 'Admin snack mode activated' : 'Admin snack mode deactivated');
        if (!nextMode) {
          setLastScannedProduct(null);
        }
        return nextMode;
      });
      return;
    }

    // Handle ZAPLATIT (payment QR generation)
    if (normalizedBarcode === ZAPLATIT_CODE) {
      setScanValue('');
      if (scanItems.length === 0) {
        setMessage('Cart is empty. Scan products first.');
        requestAnimationFrame(() => scanInputRef.current?.focus());
        return;
      }

      try {
        setLoading(true);
        setMessage('Generating payment QR...');

        const response = await axios.post('http://localhost:3001/customer/qr/direct', {
          items: scanItems
        });

        setCurrentQRData(response.data);
        setShowQRModal(true);
        setMessage('Payment QR generated');
      } catch (error) {
        console.error('Error generating payment QR:', error);
        setMessage(error.response?.data?.error || 'Failed to generate payment QR');
      } finally {
        setLoading(false);
        requestAnimationFrame(() => scanInputRef.current?.focus());
      }
      return;
    }

    try {
      setLoading(true);
      setMessage('');

      const product = await lookupProductByBarcode(barcode);
      setLastScannedProduct(product);
      addScannedProduct(product);
      setMessage(`${product.name} scanned.`);
    } catch (error) {
      console.error('Error handling barcode scan:', error);
      setLastScannedProduct(null);
      setMessage(error.response?.data?.error || 'Barcode not recognized');
    } finally {
      setScanValue('');
      setLoading(false);
      requestAnimationFrame(() => scanInputRef.current?.focus());
    }
  };

  const scannedTotal = scanItems.reduce((sum, item) => {
    const price = adminSnackMode ? (Number(item.purchase_price || 0)) : (Number(item.sale_price || item.price || 0));
    return sum + (price * item.quantity);
  }, 0);

  const scannedCount = scanItems.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div style={{
      height: '100vh',
      overflow: 'hidden',
      background: 'radial-gradient(circle at top, #16324f 0%, #0b121d 45%, #05070b 100%)',
      color: '#ffffff',
      padding: '14px 16px',
      fontFamily: 'Arial, sans-serif'
    }}>
      <div style={{
        maxWidth: '1400px',
        margin: '0 auto',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px'
      }}>
        <h1 style={{
          textAlign: 'center',
          color: '#7ff4ff',
          margin: 0,
          fontSize: 'clamp(2.2rem, 4.6vw, 4rem)',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          textShadow: '0 0 24px rgba(0, 188, 212, 0.35)'
        }}>
          Tiimi Snackbar
        </h1>
        <p style={{
          textAlign: 'center',
          margin: '0 auto',
          maxWidth: '820px',
          color: '#a9dbe4',
          fontSize: 'clamp(0.92rem, 1.4vw, 1.15rem)',
          lineHeight: 1.3
        }}>
          Scan a barcode and the product will appear instantly on the screen.
        </p>

        {message && (
            <div style={{
              maxWidth: '820px',
              margin: '0 auto',
              background: message.toLowerCase().includes('not') || message.toLowerCase().includes('error')
                ? 'rgba(211, 47, 47, 0.18)'
                : 'rgba(76, 175, 80, 0.18)',
              border: '1px solid rgba(255,255,255,0.14)',
              color: '#ffffff',
              padding: '10px 14px',
              borderRadius: '14px',
              fontSize: '0.98rem',
              textAlign: 'center'
            }}>
              {message}
            </div>
        )}

        {adminSnackMode && (
          <div style={{
            background: '#b71c1c',
            color: 'white',
            padding: '8px 12px',
            borderRadius: '8px',
            textAlign: 'center',
            fontWeight: 700,
            marginTop: '8px'
          }}>
            ADMIN SNACK TIME!
          </div>
        )}

        <div style={{
          display: 'grid',
          gridTemplateColumns: '1.25fr 0.85fr',
          gap: '14px',
          alignItems: 'stretch',
          flex: 1,
          minHeight: 0
        }}>
          <section style={{
            background: 'linear-gradient(180deg, rgba(14, 26, 39, 0.96) 0%, rgba(8, 15, 24, 0.96) 100%)',
            border: '1px solid rgba(127, 244, 255, 0.18)',
            borderRadius: '22px',
            padding: '16px',
            boxShadow: '0 24px 80px rgba(0, 0, 0, 0.4)'
          }}>
            <div style={{
              background: 'linear-gradient(135deg, rgba(0, 188, 212, 0.18) 0%, rgba(76, 175, 80, 0.12) 100%)',
              border: '1px solid rgba(127, 244, 255, 0.22)',
              borderRadius: '18px',
              padding: '14px'
            }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: '10px',
                alignItems: 'center',
                flexWrap: 'wrap'
              }}>
                <div>
                  <div style={{ color: '#7ff4ff', fontSize: '0.82rem', letterSpacing: '0.12em', textTransform: 'uppercase' }}>Scanner</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: '4px' }}>Scan the barcode</div>
                </div>
                <div style={{
                  background: 'rgba(255,255,255,0.08)',
                  borderRadius: '999px',
                  padding: '8px 12px',
                  color: '#d5f8ff',
                  fontSize: '0.85rem'
                }}>
                  {loading ? 'Reading...' : 'Ready'}
                </div>
              </div>

              <input
                ref={scanInputRef}
                value={scanValue}
                onChange={(e) => setScanValue(e.target.value)}
                onKeyDown={handleBarcodeScan}
                placeholder="Click here once, then scan products"
                autoComplete="off"
                spellCheck="false"
                style={{
                  width: '100%',
                  marginTop: '12px',
                  padding: '16px 18px',
                  fontSize: '1.2rem',
                  borderRadius: '14px',
                  border: '1px solid rgba(127, 244, 255, 0.35)',
                  outline: 'none',
                  background: '#06111c',
                  color: '#ffffff',
                  boxSizing: 'border-box',
                  boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.2)'
                }}
              />
              <div style={{ marginTop: '10px', color: '#8fb6c2', fontSize: '0.85rem' }}>
                Your scanner acts like a keyboard. Scan, then press Enter.
              </div>
            </div>

            <div style={{
              marginTop: '12px',
              minHeight: 0,
              height: 'calc(100% - 240px)',
              borderRadius: '18px',
              border: '1px solid rgba(127, 244, 255, 0.16)',
              background: 'linear-gradient(180deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.02) 100%)',
              padding: '14px',
              overflow: 'hidden'
            }}>
              <div style={{ color: '#7ff4ff', fontSize: '0.8rem', letterSpacing: '0.12em', textTransform: 'uppercase' }}>Last scan</div>
              {lastScannedProduct ? (
                <div style={{ marginTop: '10px', display: 'grid', gap: '10px' }}>
                  <div style={{ fontSize: 'clamp(1.5rem, 3vw, 2.4rem)', fontWeight: 700, lineHeight: 1.05 }}>{lastScannedProduct.name}</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px' }}>
                    <div style={{ background: 'rgba(0,0,0,0.25)', borderRadius: '14px', padding: '12px' }}>
                      <div style={{ color: '#8fb6c2', marginBottom: '4px', fontSize: '0.8rem' }}>Barcode</div>
                      <div style={{ fontSize: '1rem', fontWeight: 700, wordBreak: 'break-all' }}>{lastScannedProduct.barcode || '-'}</div>
                    </div>
                    <div style={{ background: 'rgba(0,0,0,0.25)', borderRadius: '14px', padding: '12px' }}>
                      <div style={{ color: '#8fb6c2', marginBottom: '4px', fontSize: '0.8rem' }}>Price</div>
                      <div style={{ fontSize: '1rem', fontWeight: 700 }}>{(adminSnackMode ? Number(lastScannedProduct.purchase_price || 0) : Number(lastScannedProduct.sale_price || lastScannedProduct.price || 0)).toFixed(2)} CZK</div>
                    </div>
                    <div style={{ background: 'rgba(0,0,0,0.25)', borderRadius: '14px', padding: '12px' }}>
                      <div style={{ color: '#8fb6c2', marginBottom: '4px', fontSize: '0.8rem' }}>Stock</div>
                      <div style={{ fontSize: '1rem', fontWeight: 700 }}>{lastScannedProduct.stock_quantity} units</div>
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{
                  marginTop: '18px',
                  textAlign: 'center',
                  color: '#8fb6c2',
                  fontSize: '0.98rem',
                  lineHeight: 1.45
                }}>
                  No item scanned yet.
                  <br />
                  The scanned product will appear here in a large card.
                </div>
              )}
            </div>
          </section>

          <aside style={{
            background: 'linear-gradient(180deg, rgba(14, 26, 39, 0.96) 0%, rgba(8, 15, 24, 0.96) 100%)',
            border: '1px solid rgba(127, 244, 255, 0.18)',
            borderRadius: '22px',
            padding: '16px',
            boxShadow: '0 24px 80px rgba(0, 0, 0, 0.4)',
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'center' }}>
              <h2 style={{ color: '#7ff4ff', margin: 0, fontSize: '1.35rem' }}>Scanned items</h2>
              <div style={{ color: '#a9dbe4', fontSize: '0.85rem' }}>{scannedCount} units</div>
            </div>

            <div style={{
              marginTop: '12px',
              background: 'rgba(255,255,255,0.04)',
              borderRadius: '18px',
              padding: '14px',
              flex: 1,
              minHeight: 0,
              display: 'flex',
              flexDirection: 'column'
            }}>
              {scanItems.length === 0 ? (
                <div style={{ textAlign: 'center', color: '#8fb6c2', padding: '24px 10px', fontSize: '0.95rem' }}>
                  Nothing scanned yet.
                  <br />
                  Start scanning products.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', overflow: 'hidden', flex: 1 }}>
                  {scanItems.map(item => (
                    <div key={item.barcode || item.id} style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '12px',
                      alignItems: 'center',
                      padding: '12px',
                      background: 'rgba(0,0,0,0.22)',
                      borderRadius: '14px'
                    }}>
                      <div>
                          <div style={{ fontWeight: 700, fontSize: '1rem' }}>{item.name}</div>
                        <div style={{ color: '#8fb6c2', marginTop: '3px', fontSize: '0.88rem' }}>
                          {item.quantity} x {(adminSnackMode ? Number(item.purchase_price || 0) : Number(item.sale_price || item.price || 0)).toFixed(2)} CZK
                        </div>
                      </div>
                      <div style={{
                        minWidth: '46px',
                        textAlign: 'center',
                        fontSize: '1.05rem',
                        fontWeight: 700,
                        color: '#7ff4ff'
                      }}>
                        {item.quantity}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div style={{
                borderTop: '1px solid rgba(255,255,255,0.12)',
                marginTop: '12px',
                paddingTop: '12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'baseline'
              }}>
                <span style={{ color: '#a9dbe4', fontSize: '0.9rem' }}>Total</span>
                <span style={{ color: '#7ff4ff', fontSize: '1.55rem', fontWeight: 700 }}>{scannedTotal.toFixed(2)} CZK</span>
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '12px' }}>
                <div style={{
                  flex: 1,
                  background: 'rgba(255,255,255,0.08)',
                  color: '#d5f8ff',
                  borderRadius: '14px',
                  padding: '12px 16px',
                  fontSize: '0.95rem',
                  fontWeight: 700,
                  textAlign: 'center'
                }}>
                  Scan {CLEAR_CART_LABEL} to clear cart
                </div>

                {adminSnackMode && (
                  <button
                    onClick={async () => {
                      try {
                        setLoading(true);
                        // send admin-snacks entries
                        for (const item of scanItems) {
                          await axios.post('http://localhost:3001/admin-snacks', {
                            person_name: 'AdminSnack',
                            product_id: item.id,
                            quantity: item.quantity
                          });
                        }
                        // mark as paid
                        await axios.post(`http://localhost:3001/admin-snacks/pay/person/${encodeURIComponent('AdminSnack')}`);
                        setScanItems([]);
                        setAdminSnackMode(false);
                        setMessage('Admin snacks paid — exiting admin mode');
                        requestAnimationFrame(() => scanInputRef.current?.focus());
                      } catch (err) {
                        console.error(err);
                        setMessage('Payment failed');
                      } finally {
                        setLoading(false);
                      }
                    }}
                    disabled={scanItems.length === 0}
                    style={{
                      background: scanItems.length === 0 ? 'rgba(255,255,255,0.08)' : 'linear-gradient(135deg, #d32f2f 0%, #b71c1c 100%)',
                      color: '#ffffff',
                      border: 'none',
                      padding: '12px 16px',
                      borderRadius: '14px',
                      cursor: scanItems.length === 0 ? 'not-allowed' : 'pointer',
                      flex: 1,
                      fontSize: '1rem',
                      fontWeight: 700
                    }}
                  >
                    Pay (purchase price)
                  </button>
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>

      {showQRModal && currentQRData && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.85)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          backdropFilter: 'blur(4px)'
        }}>
          <div style={{
            background: 'linear-gradient(135deg, rgba(14, 26, 39, 0.98) 0%, rgba(8, 15, 24, 0.98) 100%)',
            border: '2px solid rgba(0, 188, 212, 0.5)',
            borderRadius: '24px',
            padding: '32px',
            maxWidth: '500px',
            width: '90vw',
            textAlign: 'center',
            boxShadow: '0 24px 80px rgba(0, 188, 212, 0.2)'
          }}>
            <h2 style={{
              color: '#7ff4ff',
              margin: '0 0 20px 0',
              fontSize: '1.8rem',
              letterSpacing: '0.08em',
              textTransform: 'uppercase'
            }}>
              Payment QR
            </h2>

            {currentQRData.qrPayment?.qrImage && (
              <div style={{
                background: 'white',
                padding: '16px',
                borderRadius: '16px',
                display: 'inline-block',
                marginBottom: '20px'
              }}>
                <img
                  src={currentQRData.qrPayment.qrImage}
                  alt="Payment QR Code"
                  style={{
                    width: '280px',
                    height: '280px',
                    display: 'block'
                  }}
                />
              </div>
            )}

            <div style={{
              background: 'rgba(0, 188, 212, 0.12)',
              border: '1px solid rgba(0, 188, 212, 0.3)',
              borderRadius: '14px',
              padding: '16px',
              marginBottom: '20px',
              color: '#d5f8ff'
            }}>
              <div style={{ fontSize: '0.85rem', color: '#8fb6c2', marginBottom: '8px' }}>
                Bank Account
              </div>
              <div style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '12px' }}>
                2803389821 / 2010
              </div>

              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '10px'
              }}>
                <div style={{
                  background: 'rgba(255,255,255,0.06)',
                  borderRadius: '10px',
                  padding: '10px'
                }}>
                  <div style={{ fontSize: '0.75rem', color: '#8fb6c2' }}>Amount</div>
                  <div style={{ fontSize: '1rem', fontWeight: 700 }}>
                    {currentQRData.total.toFixed(2)} CZK
                  </div>
                </div>
                <div style={{
                  background: 'rgba(255,255,255,0.06)',
                  borderRadius: '10px',
                  padding: '10px'
                }}>
                  <div style={{ fontSize: '0.75rem', color: '#8fb6c2' }}>Variable Symbol</div>
                  <div style={{ fontSize: '1rem', fontWeight: 700, wordBreak: 'break-all' }}>
                    {currentQRData.variableSymbol}
                  </div>
                </div>
              </div>
            </div>

            <div style={{
              display: 'flex',
              gap: '12px',
              justifyContent: 'center',
              flexWrap: 'wrap'
            }}>
              <button
                onClick={() => {
                  setShowQRModal(false);
                  setScanItems([]);
                  setCurrentQRData(null);
                  setMessage('Payment QR closed. Cart cleared.');
                  requestAnimationFrame(() => scanInputRef.current?.focus());
                }}
                style={{
                  background: 'linear-gradient(135deg, #4caf50 0%, #388e3c 100%)',
                  color: '#ffffff',
                  border: 'none',
                  padding: '14px 24px',
                  borderRadius: '12px',
                  cursor: 'pointer',
                  fontSize: '1rem',
                  fontWeight: 700,
                  flex: 1,
                  minWidth: '140px',
                  transition: 'transform 0.2s'
                }}
              >
                Payment Done
              </button>
              <button
                onClick={() => {
                  setShowQRModal(false);
                  setCurrentQRData(null);
                  setMessage('Payment QR cancelled.');
                  requestAnimationFrame(() => scanInputRef.current?.focus());
                }}
                style={{
                  background: 'rgba(255,255,255,0.12)',
                  color: '#d5f8ff',
                  border: '1px solid rgba(255,255,255,0.2)',
                  padding: '14px 24px',
                  borderRadius: '12px',
                  cursor: 'pointer',
                  fontSize: '1rem',
                  fontWeight: 700,
                  minWidth: '140px',
                  transition: 'transform 0.2s'
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Customer;