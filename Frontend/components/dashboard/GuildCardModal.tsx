import React from 'react';
import Dialog from '@/components/Dialog';
import GuildOffers from '@/components/GuildOffers';

interface GuildCardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function GuildCardModal({ isOpen, onClose }: GuildCardModalProps) {
  if (!isOpen) return null;

  return (
    <Dialog
      title="Guild offers"
      intro="Get a code when you are at the counter. It lasts 15 minutes, and each offer can be used once a day."
      onClose={onClose}
      size="max-w-xl"
    >
      <GuildOffers />
    </Dialog>
  );
}
