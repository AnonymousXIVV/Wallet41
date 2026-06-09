import React from 'react';

export default function Input({
  as = 'input',
  className = '',
  error = false,
  label,
  hint,
  id,
  ...props
}) {
  const Tag = as;
  const inputId = id || (label ? `${label.replace(/\s+/g, '-').toLowerCase()}-field` : undefined);
  const fieldClass = ['ui-field', error ? 'ui-field--error' : '', className].filter(Boolean).join(' ');

  return (
    <label className="ui-field-wrap" htmlFor={inputId}>
      {label ? <span className="ui-field-label">{label}</span> : null}
      <Tag id={inputId} className={fieldClass} {...props} />
      {hint ? <span className="ui-field-hint">{hint}</span> : null}
    </label>
  );
}
