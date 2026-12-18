'use client';

import React from 'react';

interface MainLayoutWrapperProps {
  children: React.ReactNode;
  /** Background classes for the content area. Defaults to white. */
  backgroundClassName?: string;
}

export default function MainLayoutWrapper({
  children,
  backgroundClassName = 'bg-brand-card dark:bg-[#0f172a]',
}: MainLayoutWrapperProps) {
  return (
    <main 
      className="flex-1 overflow-y-auto relative"
      style={{ width: '100%' }}
    >
      <div className={`${backgroundClassName} min-h-full`}>
        {children}
      </div>
    </main>
  );
}