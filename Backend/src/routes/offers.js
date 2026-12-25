const express = require('express');

const { getPool } = require('../db');
const { requireAuth, requireStaff } = require('../utils/auth');
const { sendError } = require('../services/activity');
const { listOffers, claimOffer, cancelOffer, redeemOffer } = require('../services/guildOffers');

const router = express.Router();

const handle = (run, fallbackMessage) => async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    return res.json(await run(req));
  } catch (error) {
    return sendError(res, error, fallbackMessage);
  }
};

router.get('/', requireAuth, handle(
  async (req) => ({ offers: await listOffers(getPool(), req.user) }),
  'Unable to load Guild offers.'
));

router.post('/redeem', requireStaff, handle(
  (req) => redeemOffer(getPool(), req.user, req.body?.code),
  'Unable to use this offer code.'
));

router.post('/:offerId/claim', requireAuth, handle(
  async (req) => ({ offer: await claimOffer(getPool(), req.user, req.params.offerId) }),
  'Unable to get a code for this offer.'
));

router.delete('/:offerId/claim', requireAuth, handle(
  async (req) => {
    await cancelOffer(getPool(), req.user, req.params.offerId);
    return { offers: await listOffers(getPool(), req.user) };
  },
  'Unable to cancel this offer.'
));

module.exports = router;
