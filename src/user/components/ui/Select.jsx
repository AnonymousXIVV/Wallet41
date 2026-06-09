import React from 'react';
import Input from './Input';

export default function Select(props) {
  return <Input as="select" {...props} />;
}
