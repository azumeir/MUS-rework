const MAX_ID = 2147483647;

const hasNullCharacter = (value) => {
  if (typeof value === 'string') return value.includes('\0');
  return Boolean(value) && typeof value === 'object' && Object.values(value).some(hasNullCharacter);
};

const checkInput = (req, res, next) => {
  if (req.path.split('/').some((part) => /^\d+$/.test(part) && Number(part) > MAX_ID)) {
    return res.status(404).json({ message: 'That item was not found.' });
  }
  if (/%00/.test(req.originalUrl) || hasNullCharacter(req.body)) {
    return res.status(400).json({ message: 'The text contains a character that cannot be saved.' });
  }
  return next();
};

module.exports = { checkInput };
