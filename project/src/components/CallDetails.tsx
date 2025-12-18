import { Phone, TrendingUp, TrendingDown, AlertTriangle, CheckCircle, Clock, MessageSquare } from 'lucide-react';

interface CallDetailsProps {
  call: {
    id: string;
    avoma_call_id: string;
    timestamp: string;
    sentiment_client?: string;
    sentiment_team?: string;
    talk_time_client_percentage?: number;
    talk_time_team_percentage?: number;
    risk_flags?: string[];
    topics?: string[];
    next_steps?: string[];
    raw_json?: any;
  };
  onClose?: () => void;
}

export function CallDetails({ call, onClose }: CallDetailsProps) {
  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getSentimentColor = (sentiment?: string) => {
    if (sentiment === 'positive') return 'text-green-600 bg-green-50';
    if (sentiment === 'negative') return 'text-red-600 bg-red-50';
    return 'text-gray-600 bg-gray-50';
  };

  const getSentimentIcon = (sentiment?: string) => {
    if (sentiment === 'positive') return TrendingUp;
    if (sentiment === 'negative') return TrendingDown;
    return Clock;
  };

  const ClientSentimentIcon = getSentimentIcon(call.sentiment_client);
  const TeamSentimentIcon = getSentimentIcon(call.sentiment_team);

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-6 border-b border-gray-200">
        <div className="flex items-start justify-between">
          <div className="flex items-start space-x-4">
            <div className="p-3 bg-blue-600 rounded-lg">
              <Phone className="w-6 h-6 text-white" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-gray-900">
                {call.raw_json?.subject || 'Call Details'}
              </h3>
              <p className="text-sm text-gray-600 mt-1">{formatDate(call.timestamp)}</p>
            </div>
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 transition-colors"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      <div className="p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm font-medium text-gray-700">Client Sentiment</h4>
                <span className={`px-3 py-1 rounded-full text-xs font-medium flex items-center space-x-1 ${getSentimentColor(call.sentiment_client)}`}>
                  <ClientSentimentIcon className="w-3 h-3" />
                  <span className="capitalize">{call.sentiment_client || 'Neutral'}</span>
                </span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm font-medium text-gray-700">Team Sentiment</h4>
                <span className={`px-3 py-1 rounded-full text-xs font-medium flex items-center space-x-1 ${getSentimentColor(call.sentiment_team)}`}>
                  <TeamSentimentIcon className="w-3 h-3" />
                  <span className="capitalize">{call.sentiment_team || 'Neutral'}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-medium text-gray-700 mb-2">Talk Time Distribution</h4>
              <div className="space-y-2">
                <div>
                  <div className="flex justify-between text-xs text-gray-600 mb-1">
                    <span>Client</span>
                    <span>{call.talk_time_client_percentage || 50}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-blue-600 h-2 rounded-full transition-all duration-500"
                      style={{ width: `${call.talk_time_client_percentage || 50}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-xs text-gray-600 mb-1">
                    <span>Team</span>
                    <span>{call.talk_time_team_percentage || 50}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-green-600 h-2 rounded-full transition-all duration-500"
                      style={{ width: `${call.talk_time_team_percentage || 50}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {call.risk_flags && call.risk_flags.length > 0 && (
          <div>
            <div className="flex items-center space-x-2 mb-3">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <h4 className="text-sm font-medium text-gray-700">Risk Flags</h4>
            </div>
            <div className="flex flex-wrap gap-2">
              {call.risk_flags.map((risk, index) => (
                <span
                  key={index}
                  className="px-3 py-1 bg-amber-50 text-amber-700 rounded-full text-xs font-medium border border-amber-200"
                >
                  {risk}
                </span>
              ))}
            </div>
          </div>
        )}

        {call.topics && call.topics.length > 0 && (
          <div>
            <div className="flex items-center space-x-2 mb-3">
              <MessageSquare className="w-4 h-4 text-blue-600" />
              <h4 className="text-sm font-medium text-gray-700">Topics Discussed</h4>
            </div>
            <div className="flex flex-wrap gap-2">
              {call.topics.map((topic, index) => (
                <span
                  key={index}
                  className="px-3 py-1 bg-blue-50 text-blue-700 rounded-full text-xs font-medium border border-blue-200"
                >
                  {topic}
                </span>
              ))}
            </div>
          </div>
        )}

        {call.next_steps && call.next_steps.length > 0 && (
          <div>
            <div className="flex items-center space-x-2 mb-3">
              <CheckCircle className="w-4 h-4 text-green-600" />
              <h4 className="text-sm font-medium text-gray-700">Next Steps</h4>
            </div>
            <ul className="space-y-2">
              {call.next_steps.map((step, index) => (
                <li key={index} className="flex items-start space-x-2 text-sm text-gray-700">
                  <span className="text-green-600 mt-0.5">•</span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {call.raw_json?.recording_url && (
          <div className="pt-4 border-t border-gray-200">
            <a
              href={call.raw_json.recording_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
            >
              <Phone className="w-4 h-4 mr-2" />
              View Recording
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
