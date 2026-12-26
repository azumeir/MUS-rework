export interface ActivityEntry {
  day: string;
  time: string;
  userId: string | null;
  action: string;
  problem: string;
}

const LOG_LINE = /^(\d{4}-\d{2}-\d{2}):(\d{2}:\d{2}:\d{2}) \[(\w+)\] (\S+) by (?:user (\d+)|anonymous) .*Status: (\d{3})/;

const ACTIONS: [string, RegExp, string][] = [
  ['POST', /^auth\/login$/, 'Signed in'],
  ['POST', /^auth\/register$/, 'Created an account'],
  ['POST', /^auth\/(request-otp|verify-otp)$/, 'Used an email sign-in code'],
  ['POST', /^auth\/(forgot|reset)-password$/, 'Reset a password'],
  ['POST', /^users$/, 'Added an account'],
  ['POST', /^users\/reset-sandbox$/, 'Reset the demo data'],
  ['PATCH', /^users\/\d+\/role$/, 'Changed a role'],
  ['PATCH', /^users\/\d+$/, 'Changed account details'],
  ['DELETE', /^users\/\d+$/, 'Deleted an account'],
  ['POST', /^community-posts$/, 'Wrote a post'],
  ['POST', /^community-posts\/\d+\/upvote$/, 'Upvoted a post'],
  ['DELETE', /^community-posts\/\d+\/upvote$/, 'Removed an upvote'],
  ['PATCH', /^community-posts\/\d+\/status$/, 'Moderated a post'],
  ['DELETE', /^community-posts\/\d+$/, 'Deleted a post'],
  ['POST', /^community-posts\/\d+\/comments$/, 'Commented on a post'],
  ['DELETE', /^community-posts\/\d+\/comments\/\d+$/, 'Deleted a comment'],
  ['POST', /^events$/, 'Published an event'],
  ['DELETE', /^events\/\d+$/, 'Deleted an event'],
  ['POST', /^events\/\d+\/rsvp$/, 'Sent an RSVP'],
  ['DELETE', /^events\/\d+\/rsvp$/, 'Cancelled an RSVP'],
  ['POST', /^competition$/, 'Published a competition'],
  ['POST', /^competition\/register$/, 'Joined a competition'],
  ['DELETE', /^competition\/\d+$/, 'Deleted a competition'],
  ['POST', /^polls$/, 'Published a poll'],
  ['POST', /^polls\/\d+\/vote$/, 'Voted in a poll'],
  ['DELETE', /^polls\/\d+\/vote$/, 'Took back a vote'],
  ['DELETE', /^polls\/\d+$/, 'Deleted a poll'],
  ['POST', /^feedback$/, 'Sent feedback'],
  ['PATCH', /^feedback\//, 'Answered feedback'],
  ['DELETE', /^feedback\//, 'Deleted feedback'],
  ['POST', /^merch\/orders$/, 'Placed an order'],
  ['PATCH', /^merch\/orders\/\d+$/, 'Updated an order'],
  ['POST', /^merch\/products$/, 'Added a product'],
  ['PUT', /^merch\/products\/\d+$/, 'Changed a product'],
  ['PATCH', /^merch\/products\/\d+\/stock$/, 'Changed stock'],
  ['POST', /^offers\/redeem$/, 'Redeemed a Guild offer'],
  ['POST', /^offers\/[^/]+\/claim$/, 'Got a Guild offer code'],
  ['DELETE', /^offers\/[^/]+\/claim$/, 'Cancelled a Guild offer code'],
  ['POST', /^pass\/verify$/, 'Checked a campus pass'],
  ['POST', /^reward\/claim$/, 'Claimed reward points'],
  ['POST', /^study-pods\/reserve$/, 'Booked a study pod'],
  ['DELETE', /^study-pods\/reserve\/\d+$/, 'Cancelled a study pod'],
  ['PUT', /^timetable\/units\/[^/]+\/enrolment$/, 'Added a unit'],
  ['DELETE', /^timetable\/units\/[^/]+\/enrolment$/, 'Removed a unit'],
  ['POST', /^timetable\/\d+\/open-check-in$/, 'Opened class check-in'],
  ['POST', /^timetable\/check-in$/, 'Checked in to a class'],
  ['POST', /^calendar$/, 'Added a calendar entry'],
  ['PUT', /^calendar\/\d+$/, 'Changed a calendar entry'],
  ['DELETE', /^calendar\/\d+$/, 'Deleted a calendar entry'],
  ['POST', /^consent$/, 'Saved privacy choices'],
  ['POST', /^reco\/interests$/, 'Changed interests'],
  ['POST', /^reco\/interact$/, 'Opened a suggestion'],
];

const PROBLEMS: Record<string, string> = {
  400: 'not accepted',
  401: 'not signed in',
  403: 'not allowed',
  404: 'not found',
  409: 'not possible',
  429: 'too many tries',
};

export const parseActivity = (line: string): ActivityEntry | null => {
  const match = line.match(LOG_LINE);
  if (!match) return null;
  const [, day, time, method, path, userId, status] = match;
  const route = path.replace(/^\/(api\/)?/, '').replace(/\/$/, '');
  const known = ACTIONS.find(([verb, pattern]) => verb === method && pattern.test(route));
  const failed = Number(status) >= 400;
  const wrongPassword = failed && route === 'auth/login' && status === '401';
  return {
    day,
    time,
    userId: userId ?? null,
    action: known?.[2] ?? `${method} ${path}`,
    problem: wrongPassword ? 'wrong email or password' : failed ? PROBLEMS[status] ?? 'server error' : '',
  };
};
