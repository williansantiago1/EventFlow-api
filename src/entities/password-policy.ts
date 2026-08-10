export function assertPasswordPolicy(password: string): string | null {
  if (password.length < 8) {
    return "A senha deve ter ao menos 8 caracteres.";
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return "A senha deve conter letras e números.";
  }
  return null;
}
