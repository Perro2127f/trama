/**
 * Detección automática de país y conversión de código ISO-2 a bandera emoji.
 */

export interface CountryOption {
  code: string;
  name: string;
}

export const COMMON_COUNTRIES: CountryOption[] = [
  { code: 'PE', name: 'Perú' },
  { code: 'MX', name: 'México' },
  { code: 'CO', name: 'Colombia' },
  { code: 'AR', name: 'Argentina' },
  { code: 'CL', name: 'Chile' },
  { code: 'ES', name: 'España' },
  { code: 'EC', name: 'Ecuador' },
  { code: 'VE', name: 'Venezuela' },
  { code: 'BO', name: 'Bolivia' },
  { code: 'PY', name: 'Paraguay' },
  { code: 'UY', name: 'Uruguay' },
  { code: 'BR', name: 'Brasil' },
  { code: 'US', name: 'Estados Unidos' },
  { code: 'CA', name: 'Canadá' },
  { code: 'FR', name: 'Francia' },
  { code: 'DE', name: 'Alemania' },
  { code: 'IT', name: 'Italia' },
  { code: 'GB', name: 'Reino Unido' },
  { code: 'JP', name: 'Japón' },
  { code: 'KR', name: 'Corea del Sur' },
];

/** Convierte un código ISO de 2 letras (ej. "PE") a su emoji de bandera ("🇵🇪"). */
export function countryCodeToFlag(code?: string | null): string {
  if (!code || code.length !== 2) return '🌐';
  const upper = code.toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return '🌐';
  const base = 0x1f1e6;
  return String.fromCodePoint(
    base + (upper.charCodeAt(0) - 65),
    base + (upper.charCodeAt(1) - 65)
  );
}

/** Infiere un código de país de respaldo desde el idioma/región del navegador. */
function detectFromBrowserLocale(): string {
  try {
    const lang = navigator.language || '';
    const parts = lang.split(/[-_]/);
    if (parts.length >= 2 && /^[A-Za-z]{2}$/.test(parts[1])) {
      return parts[1].toUpperCase();
    }
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const tzMap: Record<string, string> = {
      'America/Lima': 'PE',
      'America/Mexico_City': 'MX',
      'America/Bogota': 'CO',
      'America/Argentina/Buenos_Aires': 'AR',
      'America/Santiago': 'CL',
      'Europe/Madrid': 'ES',
      'America/Guayaquil': 'EC',
      'America/Caracas': 'VE',
      'America/La_Paz': 'BO',
      'America/Asuncion': 'PY',
      'America/Montevideo': 'UY',
      'America/Sao_Paulo': 'BR',
      'America/New_York': 'US',
      'America/Los_Angeles': 'US',
      'America/Chicago': 'US',
    };
    if (tzMap[tz]) return tzMap[tz];
  } catch {
    // Ignorar errores de entorno
  }
  return 'PE';
}

const COUNTRY_CACHE_KEY = 'trama_detected_country_v1';

/** Detecta el país del usuario automáticamente (IP pública con respaldo por idioma). */
export async function detectUserCountry(): Promise<string> {
  try {
    const cached = localStorage.getItem(COUNTRY_CACHE_KEY);
    if (cached && /^[A-Z]{2}$/.test(cached)) {
      return cached;
    }
  } catch {
    // Ignorar
  }

  try {
    const res = await fetch('https://get.geojs.io/v1/ip/country.json', {
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      const data = (await res.json()) as { country?: string };
      if (data.country && /^[A-Z]{2}$/i.test(data.country)) {
        const code = data.country.toUpperCase();
        try {
          localStorage.setItem(COUNTRY_CACHE_KEY, code);
        } catch {
          // Ignorar
        }
        return code;
      }
    }
  } catch {
    // Si falla la consulta externa, usar el respaldo del navegador
  }

  return detectFromBrowserLocale();
}
