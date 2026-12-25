const axios = require('axios');

const AI_MOD_URL = process.env.AI_MOD_URL || 'http://localhost:8020/moderate';
const HELD_ACTIONS = { queue: 'flagged', flagged: 'flagged', block: 'rejected', rejected: 'rejected' };

const ABUSIVE_TERMS =
  /\b(kill\s+(yourself|urself|you|him|her|them)|kys|go\s+die|f+u+c+k+\w*|sh[i1]t+\w*|b[i1]tch\w*|c+u+n+t+s?|assholes?|retards?|retarded|whores?|sluts?|fagg?ots?|n[i1]gg\w*)\b/i;

const moderateLocally = (text) => {
  const isAbusive = ABUSIVE_TERMS.test(text);
  return {
    status: isAbusive ? 'flagged' : 'publish',
    score: isAbusive ? 1 : 0,
    meta: { source: 'local_fallback', reason: isAbusive ? 'Contains abusive language' : null }
  };
};

const moderateText = async (text, source) => {
  try {
    const { data } = await axios.post(AI_MOD_URL, { text, meta: { source } }, { timeout: 2500 });
    const { action, toxic_prob: toxicProb, ...meta } = data;
    return { status: HELD_ACTIONS[action] || 'publish', score: Number(toxicProb) || 0, meta: { source: 'ai', ...meta } };
  } catch (error) {
    console.warn('[Moderation] AI service unreachable, using the local word check:', error.message);
    return moderateLocally(text);
  }
};

module.exports = { moderateText, moderateLocally };
