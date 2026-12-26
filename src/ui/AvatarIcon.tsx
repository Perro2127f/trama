import React from 'react';
import {
  Compass,
  Crown,
  Flame,
  Gem,
  Hexagon,
  Rocket,
  Shield,
  Star,
  Swords,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { AvatarId } from '../multiplayer/profile';

interface AvatarIconProps {
  id: AvatarId | string;
  size?: number;
}

export const AvatarIcon: React.FC<AvatarIconProps> = ({ id, size = 18 }) => {
  switch (id) {
    case 'crown':
      return <Crown size={size} />;
    case 'compass':
      return <Compass size={size} />;
    case 'zap':
      return <Zap size={size} />;
    case 'hexagon':
      return <Hexagon size={size} />;
    case 'flame':
      return <Flame size={size} />;
    case 'gem':
      return <Gem size={size} />;
    case 'target':
      return <Target size={size} />;
    case 'swords':
      return <Swords size={size} />;
    case 'star':
      return <Star size={size} />;
    case 'rocket':
      return <Rocket size={size} />;
    case 'trophy':
      return <Trophy size={size} />;
    case 'shield':
    default:
      return <Shield size={size} />;
  }
};
