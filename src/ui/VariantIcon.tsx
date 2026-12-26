import React from 'react';
import { Crown, Flag, Swords, Target, Users, Zap } from 'lucide-react';
import { VariantOption } from './gameMeta';

interface VariantIconProps {
  variant: VariantOption['icon'];
  size?: number;
}

export const VariantIcon: React.FC<VariantIconProps> = ({ variant, size = 18 }) => {
  switch (variant) {
    case 'crown':
      return <Crown size={size} />;
    case 'hill':
      return <Flag size={size} />;
    case 'center':
      return <Target size={size} />;
    case 'sprint':
      return <Zap size={size} />;
    case 'teams':
      return <Users size={size} />;
    case 'classic':
    default:
      return <Swords size={size} />;
  }
};
