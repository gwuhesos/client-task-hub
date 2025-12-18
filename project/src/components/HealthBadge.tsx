import { memo } from 'react';
import { HealthStatus } from '../lib/database.types';
import { AlertCircle, CheckCircle, AlertTriangle } from 'lucide-react';

interface HealthBadgeProps {
  status: HealthStatus | null;
  isOverridden?: boolean;
  size?: 'sm' | 'md' | 'lg';
  showIcon?: boolean;
}

export const HealthBadge = memo(function HealthBadge({ status, isOverridden = false, size = 'md', showIcon = true }: HealthBadgeProps) {
  if (!status) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full bg-gray-100 text-gray-700">
        Unknown
      </span>
    );
  }

  const colors = {
    green: {
      bg: 'bg-[#3CCB77]/10',
      text: 'text-[#3CCB77]',
      border: 'border-[#3CCB77]/20',
    },
    yellow: {
      bg: 'bg-[#F7C948]/10',
      text: 'text-[#F7C948]',
      border: 'border-[#F7C948]/20',
    },
    red: {
      bg: 'bg-[#E24A4A]/10',
      text: 'text-[#E24A4A]',
      border: 'border-[#E24A4A]/20',
    },
  };

  const sizes = {
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-2.5 py-1 text-sm',
    lg: 'px-3 py-1.5 text-base',
  };

  const icons = {
    green: CheckCircle,
    yellow: AlertTriangle,
    red: AlertCircle,
  };

  const Icon = icons[status];
  const colorScheme = colors[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 ${sizes[size]} font-medium rounded-full ${colorScheme.bg} ${colorScheme.text} border ${colorScheme.border}`}
    >
      {showIcon && <Icon className="w-3.5 h-3.5" />}
      <span className="capitalize">{status}</span>
      {isOverridden && <span className="text-xs opacity-70">(Override)</span>}
    </span>
  );
});
