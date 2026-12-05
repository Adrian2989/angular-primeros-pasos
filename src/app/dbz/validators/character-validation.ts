import { Character } from '../interfaces/character.interface';

export const MAX_CHARACTER_NAME_LENGTH = 80;
export const MAX_CHARACTER_POWER = Number.MAX_SAFE_INTEGER;
export const FRACTIONAL_POWER_ERROR = 'El poder debe ser un número entero, sin decimales.';
export interface CharacterValidationErrors {
  name: string | null;
  power: string | null;
}

// Inspect the decimal representation before Number conversion can hide a fraction.
export function hasFractionalPowerInput(text: string): boolean {
  const match = /^[+-]?(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/.exec(text);
  if (!match) return false;
  const fraction = match[2] ?? match[3] ?? '';
  const digits = ((match[1] ?? '') + fraction).replace(/^0+/, '');
  if (!digits) return false;
  const trailingZeros = digits.length - digits.replace(/0+$/, '').length;
  return fraction.length - Number(match[4] ?? '0') > trailingZeros;
}

export function validateCharacter(value: unknown): CharacterValidationErrors {
  const character = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
  const name = character['name'];
  const power = character['power'];
  let nameError: string | null = null;
  let powerError: string | null = null;

  if (typeof name !== 'string' || !name.trim()) nameError = 'Escribe un nombre que no esté vacío.';
  else if (name.trim().length > MAX_CHARACTER_NAME_LENGTH) nameError = 'El nombre debe tener como máximo 80 caracteres.';

  if (power === null || power === undefined) powerError = 'Escribe el poder del personaje.';
  else if (typeof power !== 'number' || !Number.isFinite(power)) powerError = 'Escribe un poder numérico válido.';
  else if (power < 0) powerError = 'El poder no puede ser negativo.';
  else if (power > MAX_CHARACTER_POWER) powerError = 'El poder no puede superar 9007199254740991.';
  else if (!Number.isInteger(power)) powerError = FRACTIONAL_POWER_ERROR;

  return { name: nameError, power: powerError };
}

export function isValidCharacter(value: unknown): value is Character {
  const errors = validateCharacter(value);
  return errors.name === null && errors.power === null;
}
