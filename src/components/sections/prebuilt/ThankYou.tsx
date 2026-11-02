import React, { useState } from 'react';
import { cn } from '../../../lib/utils';
import api from '../../../lib/api';
import { CheckCircle2, ArrowRight, Loader2, Sparkles, Send } from 'lucide-react';
import type { SurveyQuestion, ThankYouContent } from '../../../types';

interface ThankYouProps {
  content: ThankYouContent;
  styles: any;
  isEditing?: boolean;
  leadId?: string;
  onPrimaryAction?: () => void;
}

const DEFAULT_QUESTIONS: SurveyQuestion[] = [
  {
    id: 'monthlyShipments',
    question: 'Average number of shipments per month',
    type: 'radio',
    options: ['0–10', '10–50', '50–100', '100+'],
  },
  {
    id: 'cargoType',
    question: 'Shipment Type / Cargo Type',
    type: 'radio',
    options: ['Part Truck Load (PTL)', 'Full Truck Load (FTL)', 'Both'],
  },
  {
    id: 'shipmentRoutes',
    question: 'Primary Shipment Routes / Regions',
    type: 'radio',
    options: ['Within City', 'Within State', 'Inter-State', 'Pan-India'],
  },
  {
    id: 'shipmentWeight',
    question: 'Average Shipment Weight or Volume',
    type: 'radio',
    options: ['<5,000 kg', '5,001–10,000 kg', '10,001–20,000 kg', '20,001+kg'],
  },
  {
    id: 'serviceFrequency',
    question: 'Expected Service Frequency',
    type: 'radio',
    options: ['Daily', 'Weekly', 'Monthly', 'On-demand'],
  },
];

const ThankYou: React.FC<ThankYouProps> = ({
  content = {} as any,
  styles = {},
  isEditing,
  leadId,
  onPrimaryAction,
}) => {
  const heading = content?.heading?.trim() || 'Connect With Us';
  const title = content?.title?.trim() || 'Thank You!';
  const message =
    content?.message?.trim() ||
    'Thank you for your interest! We will get in touch with you shortly.';
  const buttonText = content?.buttonText?.trim() || 'Back to Landing Page';

  const surveyTitle =
    content?.surveyTitle?.trim() || 'Tell Us More About Your Requirement';
  const surveySubtitle =
    content?.surveySubtitle?.trim() ||
    'Help us customize the best logistics solution for your business.';

  const questions: SurveyQuestion[] =
    content?.surveyQuestions && content.surveyQuestions.length > 0
      ? content.surveyQuestions
      : DEFAULT_QUESTIONS;

  const headingParts = heading.split(' ');
  const headingAccent = headingParts[0] || 'Connect';
  const headingRest = headingParts.slice(1).join(' ') || 'With Us';

  const headingColor = content?.headingColor || styles?.headingColor || '#0A2A57';
  const headingBgColor = content?.headingBgColor || 'transparent';
  const headingBorderColor = content?.headingBorderColor || 'transparent';
  const titleColor = content?.titleColor || styles?.textColor || '#111827';
  const titleBgColor = content?.titleBgColor || 'transparent';
  const titleBorderColor = content?.titleBorderColor || 'transparent';
  const messageColor = content?.messageColor || styles?.textColor || '#4B5563';
  const messageBgColor = content?.messageBgColor || 'transparent';
  const messageBorderColor = content?.messageBorderColor || 'transparent';
  const buttonTextColor = content?.buttonTextColor || '#ffffff';
  const buttonBgColor = content?.buttonTextBgColor || styles?.primaryColor || '#E31837';
  const buttonBorderColor = content?.buttonTextBorderColor || 'transparent';

  // Survey State
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSelectOption = (questionTitle: string, option: string) => {
    if (isEditing || isSubmitted) return;
    setAnswers((prev) => ({
      ...prev,
      [questionTitle]: option,
    }));
  };

  const handleTextChange = (questionTitle: string, value: string) => {
    if (isEditing || isSubmitted) return;
    setAnswers((prev) => ({
      ...prev,
      [questionTitle]: value,
    }));
  };

  const handleSurveySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isEditing) return;

    const answeredCount = Object.keys(answers).length;
    if (answeredCount === 0) {
      setSubmitError('Please select at least one option or click "Skip" below.');
      return;
    }

    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const activeLeadId = leadId || sessionStorage.getItem('lastLeadId');

      if (activeLeadId) {
        await api.patch(`/leads/${activeLeadId}/additional-details`, {
          surveyAnswers: answers,
        });
      } else {
        console.warn('No active leadId found. Preview mode simulated.');
      }

      setIsSubmitted(true);
    } catch (err: any) {
      console.error('Failed to submit survey answers:', err);
      setSubmitError(
        err?.response?.data?.message || 'Failed to save responses. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      className="min-h-screen bg-[#F7F8FA] py-10 md:py-16 px-4 sm:px-6 lg:px-8"
      style={{ backgroundColor: styles?.backgroundColor || '#F7F8FA' }}
    >
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Page Top Heading */}
        <h1
          className="text-3xl sm:text-4xl md:text-5xl font-extrabold text-[#0A2A57] tracking-tight leading-none"
          style={{
            color: headingColor,
            backgroundColor: headingBgColor,
            border:
              headingBorderColor !== 'transparent'
                ? `1px solid ${headingBorderColor}`
                : undefined,
          }}
        >
          <span className="text-[#E31837]" style={{ color: styles?.primaryColor || '#E31837' }}>
            {headingAccent}{' '}
          </span>
          <span>{headingRest}</span>
        </h1>

        {/* ONE Unified White Container */}
        <div
          className="bg-white border border-gray-200/90 rounded-2xl shadow-sm overflow-hidden"
          style={{ borderColor: styles?.borderColor || '#e5e7eb' }}
        >
          {/* Top Thank You Confirmation Banner */}
          <div className="p-8 sm:p-10 text-center bg-white border-b border-gray-150">
            <div className="w-14 h-14 bg-emerald-50 border-2 border-emerald-300 rounded-full flex items-center justify-center mx-auto mb-4 text-emerald-600 shadow-xs animate-in zoom-in duration-300">
              <CheckCircle2 className="w-7 h-7" />
            </div>

            <h2
              className="text-3xl sm:text-4xl font-extrabold text-gray-950 tracking-tight"
              style={{
                color: titleColor,
                backgroundColor: titleBgColor,
                border:
                  titleBorderColor !== 'transparent'
                    ? `1px solid ${titleBorderColor}`
                    : undefined,
              }}
            >
              {title}
            </h2>

            <p
              className="mt-3 text-base sm:text-lg text-gray-600 max-w-xl mx-auto leading-relaxed"
              style={{
                color: messageColor,
                backgroundColor: messageBgColor,
                border:
                  messageBorderColor !== 'transparent'
                    ? `1px solid ${messageBorderColor}`
                    : undefined,
              }}
            >
              {message}
            </p>
          </div>

          {/* Survey Area */}
          {isSubmitted ? (
            <div className="p-8 sm:p-12 text-center space-y-4 animate-in fade-in duration-300">
              <div className="w-12 h-12 bg-red-50 text-[#E31837] border border-red-200 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-[#0A2A57]">
                Requirements Saved Successfully!
              </h3>
              <p className="text-sm text-gray-600 max-w-md mx-auto">
                Thank you for providing the extra details. Our team is already analyzing your requirements to offer you the most competitive rates.
              </p>
              <div className="pt-4">
                <button
                  type="button"
                  onClick={onPrimaryAction}
                  className="inline-flex items-center justify-center rounded-full bg-[#E31837] text-white px-7 py-3 text-xs font-bold uppercase tracking-wider hover:bg-[#c4122d] transition-all shadow-sm"
                >
                  <span>{buttonText}</span>
                  <ArrowRight className="w-4 h-4 ml-2" />
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSurveySubmit} className="p-6 sm:p-10 space-y-8">
              {/* Optional Section Header */}
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-red-50 text-[#E31837] border border-red-200">
                  <Sparkles className="w-3 h-3" />
                  Optional Quick Questions
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-[#0A2A57]">
                  {surveyTitle}
                </h3>
                <p className="text-xs sm:text-sm text-gray-500">
                  {surveySubtitle}
                </p>
              </div>

              {/* Questions List (Clean, seamlessly separated) */}
              <div className="divide-y divide-gray-150">
                {questions.map((q, idx) => {
                  const currentAnswer = answers[q.question] || '';

                  return (
                    <div key={q.id || idx} className={cn('py-5 first:pt-0 last:pb-0 space-y-3')}>
                      <label className="block text-sm sm:text-base font-bold text-gray-900">
                        <span className="text-[#E31837] mr-1.5 font-bold">{idx + 1}.</span>
                        {q.question}
                      </label>

                      {/* Radio Option Pills */}
                      {(!q.type || q.type === 'radio') && q.options && (
                        <div className="flex flex-wrap gap-2.5">
                          {q.options.map((option) => {
                            const isSelected = currentAnswer === option;
                            return (
                              <button
                                key={option}
                                type="button"
                                onClick={() => handleSelectOption(q.question, option)}
                                className={cn(
                                  'inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-xs sm:text-sm font-semibold transition-all',
                                  isSelected
                                    ? 'border-[#E31837] bg-red-50/70 text-[#E31837] shadow-xs ring-1 ring-[#E31837]'
                                    : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50'
                                )}
                              >
                                <span
                                  className={cn(
                                    'w-3.5 h-3.5 rounded-full border flex items-center justify-center transition-colors',
                                    isSelected
                                      ? 'border-[#E31837] bg-[#E31837]'
                                      : 'border-gray-300 bg-white'
                                  )}
                                >
                                  {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                                </span>
                                <span>{option}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Dropdown Select Option */}
                      {q.type === 'select' && q.options && (
                        <select
                          value={currentAnswer}
                          onChange={(e) => handleTextChange(q.question, e.target.value)}
                          className="w-full sm:max-w-md px-3.5 py-2.5 rounded-lg border border-gray-300 bg-white text-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#0A2A57]"
                        >
                          <option value="">-- Select an option --</option>
                          {q.options.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      )}

                      {/* Free Text Input Option */}
                      {q.type === 'text' && (
                        <input
                          type="text"
                          value={currentAnswer}
                          placeholder={q.placeholder || 'Type your answer here...'}
                          onChange={(e) => handleTextChange(q.question, e.target.value)}
                          className="w-full sm:max-w-md px-3.5 py-2.5 rounded-lg border border-gray-300 bg-white text-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#0A2A57]"
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Error Message */}
              {submitError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-xs font-semibold">
                  {submitError}
                </div>
              )}

              {/* Action Buttons */}
              <div className="pt-4 border-t border-gray-150 flex flex-col sm:flex-row items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={onPrimaryAction}
                  className="text-xs sm:text-sm font-bold text-gray-500 hover:text-gray-900 transition-colors order-2 sm:order-1"
                >
                  Skip & Go Back
                </button>

                <div className="flex items-center gap-3 w-full sm:w-auto order-1 sm:order-2">
                  <button
                    type="submit"
                    disabled={isSubmitting || isEditing}
                    className={cn(
                      'w-full sm:w-auto inline-flex items-center justify-center rounded-full bg-[#E31837] text-white px-8 py-3 text-xs sm:text-sm font-bold uppercase tracking-wider transition-all shadow-md hover:bg-[#c4122d]',
                      isSubmitting ? 'opacity-70 cursor-not-allowed' : 'active:scale-[0.98]'
                    )}
                    style={{
                      backgroundColor: buttonBgColor,
                      color: buttonTextColor,
                    }}
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Saving Details...
                      </>
                    ) : (
                      <>
                        <span>Submit Additional Details</span>
                        <Send className="w-3.5 h-3.5 ml-2" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
};

export default ThankYou;
