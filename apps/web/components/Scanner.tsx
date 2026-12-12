'use client';
import { useEffect, useState } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { saveCheckIn } from '../lib/db';

export default function Scanner({ eventId, gateId }: { eventId: string; gateId: string }) {
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const scanner = new Html5QrcodeScanner(
      "reader",
      { fps: 10, qrbox: { width: 250, height: 250 } },
      false
    );

    scanner.render(
      async (decodedText) => {
        scanner.clear();
        try {
          // Assuming QR code contains profileId
          await saveCheckIn({
            profileId: decodedText,
            eventId,
            gateId,
            status: 'CHECKED_IN',
            timestamp: new Date().toISOString(),
          });
          setResult(`Checked in: ${decodedText}`);
          setError(null);
        } catch {
          setError('Failed to save scan offline.');
        }
      },
      () => {
        // Ignore scan frame decode errors
      }
    );

    return () => {
      scanner.clear();
    };
  }, [eventId, gateId]);

  return (
    <div>
      <div id="reader" style={{ width: '100%' }}></div>
      {result && <div style={{ color: 'green' }}>{result}</div>}
      {error && <div style={{ color: 'red' }}>{error}</div>}
    </div>
  );
}
