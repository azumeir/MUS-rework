const PASSWORD_RULE =
  'Password must be at least 8 characters long and include uppercase, lowercase, a number, and a special character.';

const isStrongPassword = (value) =>
  typeof value === 'string' &&
  value.length >= 8 &&
  [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z\d\s]/].every((pattern) => pattern.test(value));

module.exports = { PASSWORD_RULE, isStrongPassword };
