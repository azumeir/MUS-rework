import React from 'react';
import type { Metadata } from 'next';
import PrivacyChoicesButton from '@/components/PrivacyChoicesButton';
import { page, PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Privacy and terms - MUSEngage' };

const heading = 'text-xl font-bold mb-3';
const list = 'list-disc pl-5 space-y-2';

export default function PrivacyPage() {
  return (
    <div className={page}>
      <PageHeader title="Privacy and terms" />
      <div className="mt-8 max-w-3xl space-y-10 text-base">
        <section aria-labelledby="about-heading">
          <h2 id="about-heading" className={heading}>
            About this site
          </h2>
          <p>
            MUSEngage is a student project made for coursework at Murdoch University. It is not an official university
            service. Classes, events, Guild offers and shop orders here are for demonstration, so shops and cafes on campus
            will not accept them.
          </p>
        </section>

        <section aria-labelledby="stored-heading">
          <h2 id="stored-heading" className={heading}>
            What we store
          </h2>
          <ul className={list}>
            <li>Your name, email address, phone number, student ID and role. Your password is stored scrambled, so nobody can read it.</li>
            <li>What you do on the site: units, class check-ins, points, RSVPs, votes, posts, comments, study pod bookings, Guild offers and orders.</li>
            <li>Feedback you send, with any photo you attach. If you send it without your name, your account is not saved with it.</li>
            <li>The time, network address and browser used when you sign in, and a log of changes made on the site. Administrators can read that log.</li>
          </ul>
        </section>

        <section aria-labelledby="browser-heading">
          <h2 id="browser-heading" className={heading}>
            What stays in your browser
          </h2>
          <p>
            Your sign-in, cart, light or dark setting and privacy choices are kept in your browser. One cookie remembers your
            privacy choices for a year.
          </p>
          <div className="mt-4">
            <PrivacyChoicesButton />
          </div>
        </section>

        <section aria-labelledby="terms-heading">
          <h2 id="terms-heading" className={heading}>
            Using the site
          </h2>
          <ul className={list}>
            <li>Posts and comments are checked, and staff can hide or remove them.</li>
            <li>No payments are taken. Please do not enter card details anywhere on this site.</li>
            <li>Demo accounts are shared, so do not put anything private in them.</li>
            <li>
              The site goes back to its starting data once a day, after midnight Singapore time. That deletes accounts people
              have created, along with their posts, orders, bookings and feedback. The log of changes is kept.
            </li>
          </ul>
        </section>

        <section aria-labelledby="photos-heading">
          <h2 id="photos-heading" className={heading}>
            Product photos
          </h2>
          <p>
            The merchandise photos and product names come from the School Locker online shop and belong to their owners. They
            are used here only to demonstrate a student shop for coursework. Nothing shown is for sale on this site.
          </p>
        </section>
      </div>
    </div>
  );
}
