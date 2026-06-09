import React from 'react';

export default function Card({ className = '', children, as: Tag = 'div', ...props }) {
  const classes = ['ui-card', className].filter(Boolean).join(' ');
  return (
    <Tag className={classes} {...props}>
      {children}
    </Tag>
  );
}

export function CardHeader({ className = '', children }) {
  return <div className={['ui-card__header', className].filter(Boolean).join(' ')}>{children}</div>;
}

export function CardBody({ className = '', children }) {
  return <div className={['ui-card__body', className].filter(Boolean).join(' ')}>{children}</div>;
}

export function CardFooter({ className = '', children }) {
  return <div className={['ui-card__footer', className].filter(Boolean).join(' ')}>{children}</div>;
}
