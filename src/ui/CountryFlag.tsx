import React, { useState } from 'react';
import { Globe } from 'lucide-react';

interface CountryFlagProps {
  code?: string | null;
  size?: number;
}

/**
 * Muestra la bandera real en imagen PNG (funciona en Windows PC, macOS, Linux, Android e iOS,
 * evitando el fallo de Windows donde los emojis de bandera se ven como letras "PE").
 */
export const CountryFlag: React.FC<CountryFlagProps> = ({ code, size = 18 }) => {
  const [failed, setFailed] = useState(false);

  if (!code || code.length !== 2 || !/^[A-Za-z]{2}$/.test(code) || failed) {
    return <Globe size={Math.max(12, size - 4)} style={{ opacity: 0.75, flexShrink: 0 }} />;
  }

  const lower = code.toLowerCase();
  const height = Math.round(size * 0.72);

  return (
    <img
      src={`https://flagcdn.com/w40/${lower}.png`}
      alt={code.toUpperCase()}
      width={size}
      height={height}
      loading="lazy"
      onError={() => setFailed(true)}
      style={{
        display: 'inline-block',
        verticalAlign: 'middle',
        borderRadius: 2,
        objectFit: 'cover',
        flexShrink: 0,
        boxShadow: '0 0 0 1px rgba(255,255,255,0.18)',
      }}
    />
  );
};
