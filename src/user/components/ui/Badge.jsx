import React from 'react';

const TONE_CLASS = {
  default: 'ui-badge',
  success: 'ui-badge ui-badge--success',
  warning: 'ui-badge ui-badge--warning',
  danger: 'ui-badge ui-badge--danger',
  info: 'ui-badge ui-badge--info',
};

export default function Badge({ tone = 'default', className = '', children }) {
  const classes = [TONE_CLASS[tone] || TONE_CLASS.default, className].filter(Boolean).join(' ');
  return <span className={classes}>{children}</span>;
}
