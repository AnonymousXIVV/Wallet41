import React, { useEffect } from 'react';
import Button from './Button';

export default function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = 'md',
  className = '',
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const dialogClass = ['ui-modal__dialog', `ui-modal__dialog--${size}`, className]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="ui-modal" role="presentation" onMouseDown={onClose}>
      <div
        className={dialogClass}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? 'ui-modal-title' : undefined}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {title ? (
          <header className="ui-modal__header">
            <h2 id="ui-modal-title" className="ui-modal__title">
              {title}
            </h2>
            <Button variant="ghost" type="button" className="ui-modal__close" onClick={onClose} aria-label="Close">
              <i className="fas fa-times" aria-hidden />
            </Button>
          </header>
        ) : null}
        <div className="ui-modal__body">{children}</div>
        {footer ? <footer className="ui-modal__footer">{footer}</footer> : null}
      </div>
    </div>
  );
}
