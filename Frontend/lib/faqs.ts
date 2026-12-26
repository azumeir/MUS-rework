import { emailEnabled } from './features';

export type FaqTopic = 'Signing in' | 'Classes and events' | 'Pass and offers' | 'Merchandise' | 'Privacy';

export interface Faq {
  id: string;
  topic: FaqTopic;
  question: string;
  answer: string;
  needsEmail?: boolean;
}

export const FAQ_TOPICS: FaqTopic[] = ['Signing in', 'Classes and events', 'Pass and offers', 'Merchandise', 'Privacy'];

const ALL_FAQS: Faq[] = [
  {
    id: 'sign-in',
    topic: 'Signing in',
    question: 'How do I sign in?',
    answer: 'Choose a demo account on the sign-in page, or type your email address and password.',
  },
  {
    id: 'reset-password',
    topic: 'Signing in',
    question: 'I forgot my password. What now?',
    answer: 'Choose Forgot password on the sign-in page. We email you a 6-digit code, then you set a new password.',
    needsEmail: true,
  },
  {
    id: 'staff-accounts',
    topic: 'Signing in',
    question: 'How do staff get an account?',
    answer: 'An administrator adds them from the Accounts page.',
  },
  {
    id: 'phone',
    topic: 'Signing in',
    question: 'Which phone numbers can I sign up with?',
    answer: 'Singapore numbers with 8 digits, for example +65 8123 4567.',
    needsEmail: true,
  },
  {
    id: 'units',
    topic: 'Classes and events',
    question: 'How do I add my classes?',
    answer: 'Open Timetable, choose My units and add the units you are taking. Your dashboard and calendar follow that list.',
  },
  {
    id: 'check-in',
    topic: 'Classes and events',
    question: 'How do I check in to a class?',
    answer: 'When your lecturer opens check-in, scan the code on screen from Campus pass, or type it under the class in Timetable. You earn points for each class.',
  },
  {
    id: 'polls',
    topic: 'Classes and events',
    question: 'Can I change my vote in a poll?',
    answer: 'Yes. Choose your answer again to take the vote back, then choose another.',
  },
  {
    id: 'pass',
    topic: 'Pass and offers',
    question: 'Why does my campus pass keep changing?',
    answer: 'Each code lasts 5 minutes, so nobody can use a screenshot of your pass.',
  },
  {
    id: 'offers',
    topic: 'Pass and offers',
    question: 'How do I use a Guild offer?',
    answer: 'Open Guild offers when you are at the counter and choose Get code. Staff scan the code and give you the discount. A code lasts 15 minutes, and each offer can be used once a day.',
  },
  {
    id: 'order',
    topic: 'Merchandise',
    question: 'How do I pay for an order?',
    answer: 'You pay when you collect it. No card details are taken online.',
  },
  {
    id: 'collect',
    topic: 'Merchandise',
    question: 'How do I know my order is ready?',
    answer: 'Open Merchandise, then My orders. The order says ready to collect and shows the pickup place you chose.',
  },
  {
    id: 'privacy',
    topic: 'Privacy',
    question: 'What does the site store about me?',
    answer: 'The privacy page lists it. You can change your cookie choices at any time.',
  },
];

export const FAQS = ALL_FAQS.filter((faq) => emailEnabled || !faq.needsEmail);
