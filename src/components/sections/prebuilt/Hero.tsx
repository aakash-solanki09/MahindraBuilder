import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import api from '../../../lib/api';
import { resolveMediaUrl } from '../../../lib/media';
import { cn } from '../../../lib/utils';
import { useBuilderStore } from '../../../store/useBuilderStore';
import { getStoredUTMParams } from '../../../lib/utm';

interface HeroProps {
  content: {
    title1?: string;
    title2?: string;
    title3?: string;
    title1Color?: string;
    title2Color?: string;
    title3Color?: string;
    title1BgColor?: string;
    title2BgColor?: string;
    title3BgColor?: string;
    title1BorderColor?: string;
    title2BorderColor?: string;
    title3BorderColor?: string;
    title?: string;
    subtitle: string;
    submitButtonText?: string;
    buttonText: string;
    backgroundImage?: string;
    formTitle?: string;
    formFields?: Array<{
      name: string;
      label?: string;
      placeholder: string;
      type: string;
      prefix?: string;
      maxLength?: number;
      options?: string[];
      labelColor?: string;
      labelBgColor?: string;
      labelBorderColor?: string;
      placeholderColor?: string;
      placeholderBgColor?: string;
      placeholderBorderColor?: string;
    }>;
    formTitleColor?: string;
    formTitleBgColor?: string;
    submitButtonTextColor?: string;
    submitButtonTextBgColor?: string;
    submitButtonTextBorderColor?: string;
    subtitleColor?: string;
    subtitleBgColor?: string;
    thankYouHeading?: string;
    thankYouTitle?: string;
    thankYouMessage?: string;
    thankYouButtonText?: string;
  };
  styles: any;
  isEditing?: boolean;
}

const Hero: React.FC<HeroProps> = ({
  content,
  styles,
  isEditing,
}) => {
  const { view, page } = useBuilderStore();
  const navigate = useNavigate();
  const location = useLocation();
  const { slug } = useParams<{ slug: string }>();

  const [formData, setFormData] = useState<any>({});
  const [loading, setLoading] = useState(false);
  const [isCompactDesktop, setIsCompactDesktop] = useState(false);
  const [otp, setOtp] = useState('');
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);

  const [isOtpModalOpen, setIsOtpModalOpen] = useState(false);
  const [otpError, setOtpError] = useState('');
  const [resendTimer, setResendTimer] = useState(0);

  useEffect(() => {
    let interval: any;
    if (resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);

  // Builder mobile/tablet view
  const isCenteredView =
    view === 'mobile' || view === 'tablet';

  // Default fields (fallback when no custom fields defined in builder)
  const defaultFormFields = [
    { name: 'first_name', label: 'First Name *', placeholder: 'Enter first name...', type: 'text' as const, required: true, pattern: '^[A-Za-z ]+$', inputMode: 'text' as const, salesforceFieldId: 'first_name' },
    { name: 'last_name', label: 'Last Name *', placeholder: 'Enter last name...', type: 'text' as const, required: true, pattern: '^[A-Za-z ]+$', inputMode: 'text' as const, salesforceFieldId: 'last_name' },
    { name: 'email', label: 'Email *', placeholder: 'Enter email address...', type: 'email' as const, required: true, inputMode: 'email' as const, salesforceFieldId: 'email' },
    { name: 'mobile', label: 'Mobile *', placeholder: 'Enter 10-digit mobile...', type: 'text' as const, required: true, maxLength: 10, pattern: '[0-9]*', prefix: '+91', inputMode: 'numeric' as const, salesforceFieldId: 'mobile' },
    { name: 'company', label: 'Company *', placeholder: 'Enter company name...', type: 'text' as const, required: true, pattern: '^[A-Za-z ]+$', inputMode: 'text' as const, salesforceFieldId: 'company' },
    { name: 'city', label: 'City *', placeholder: 'Enter city...', type: 'text' as const, required: true, pattern: '^[A-Za-z ]+$', inputMode: 'text' as const, salesforceFieldId: 'city' },
    { name: 'zip', label: 'Pin Code *', placeholder: 'Enter pin code...', type: 'text' as const, required: true, maxLength: 20, pattern: '[0-9]*', inputMode: 'numeric' as const, salesforceFieldId: 'zip' },
    { name: '00N4x00000bbbE3', label: 'Interested In *', placeholder: 'Select Option', type: 'select' as const, required: true, options: ['Surface Express'], salesforceFieldId: '00N4x00000bbbE3' },
    { name: '00N4x00000bbbEM', label: 'Remarks *', placeholder: 'Enter remarks...', type: 'text' as const, required: true, maxLength: 255, salesforceFieldId: '00N4x00000bbbEM' },
    { name: 'Vertical_DH__c', type: 'hidden' as const, placeholder: 'Not specified', salesforceFieldId: 'Vertical_DH__c' },
    { name: 'lead_source', type: 'hidden' as const, placeholder: 'Campaign', salesforceFieldId: 'lead_source' },
    { name: 'Entity__c', type: 'hidden' as const, placeholder: 'MESPL', salesforceFieldId: 'Entity__c' }
  ];

  // 🔥 DYNAMIC: Use builder-defined fields if explicitly set (even empty array = user cleared), otherwise fallback to defaults
  const hasCustomFields = content && Array.isArray(content.formFields);

  const fields = (hasCustomFields && content?.formFields ? content.formFields : defaultFormFields).map((field: any) => {
    // Ensure each field has a salesforceFieldId (default to field name if not set)
    if (!field.salesforceFieldId) field.salesforceFieldId = field.name;
    // Ensure type is valid
    if (!['text', 'email', 'select', 'textarea', 'number', 'tel', 'hidden'].includes(field.type)) {
      field.type = 'text';
    }
    return field;
  });

  const submitLeadData = async () => {
    const isPreview = slug === 'preview' || location.pathname.includes('/preview');
    const resolvedSlug = isPreview 
      ? (page?.slug && page.slug !== 'preview' ? page.slug : 'mahindralogistic') 
      : (slug || page?.slug || 'mahindralogistic');
    const resolvedName = isPreview 
      ? (page?.pageName || 'Mahindra Logistics') 
      : (page?.pageName || resolvedSlug);

    const storedUTM = getStoredUTMParams();

    // Inject hidden field defaults if not in formData
    const finalFormData = { ...formData };
    fields.forEach((f: any) => {
      if (f.type === 'hidden' && !finalFormData[f.name] && f.placeholder) {
        finalFormData[f.name] = f.placeholder;
      }
    });

    // Build Salesforce field mapping from dynamic fields
    const salesforceFieldMap: Record<string, string> = {};
    fields.forEach((f: any) => {
      if (f.salesforceFieldId) {
        salesforceFieldMap[f.name] = f.salesforceFieldId;
      }
    });

    // Smartly extract remarks/message regardless of what the SF ID is
    const remarksField = fields.find((f: any) => 
      f.label?.toLowerCase().includes('remark') || 
      f.label?.toLowerCase().includes('message') ||
      f.name === 'message' || 
      f.name === 'remarks'
    );
    const computedRemarks = remarksField ? finalFormData[remarksField.name] : '';

    // Use page-specific Salesforce config if available
    const sfConfig = (content as any).salesforce || {};

    const res = await api.post('/leads', {
      ...finalFormData,
      ...storedUTM,
      _fieldMap: salesforceFieldMap,   // Dynamic field mapping for server
      _salesforce: sfConfig,           // Per-page Salesforce config
      _computedRemarks: computedRemarks, // Pass computed remarks to backend
      sourcePageName: resolvedName,
      sourcePageSlug: resolvedSlug,
      sourcePath: location.pathname,
      pageId: page?._id
    });
    return res.data;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Dynamic validation based on field configs
    const nameRegex = /^[A-Za-z ]+$/;
    const mobileField = fields.find((f: any) => f.name === 'mobile' || f.type === 'tel' || (f.inputMode === 'numeric' && f.maxLength === 10));
    const phone = mobileField ? String(formData[mobileField.name] || '').replace(/\D/g, '') : '';

    for (const field of fields) {
      if (field.type === 'hidden') continue; // Do not validate hidden fields

      const val = formData[field.name];
      const isRequired = field.required !== false;

      if (isRequired && (!val || !String(val).trim())) {
        alert(`${field.label || field.name} is required.`);
        return;
      }

      // Name fields validation
      if (field.pattern === '^[A-Za-z ]+$' && val && !nameRegex.test(String(val))) {
        alert(`${field.label || field.name} should contain only alphabets and spaces.`);
        return;
      }

      // Numeric fields validation
      if (field.pattern === '[0-9]*' && val && !/^[0-9]+$/.test(String(val))) {
        alert(`${field.label || field.name} should contain only numbers.`);
        return;
      }
    }

    if (mobileField) {
      if (!phone || phone.length < 10) {
        alert('Please enter a valid 10-digit mobile number.');
        return;
      }
    }

    setSendingOtp(true);
    try {
      await api.post('/otp/send-otp', { mobile: phone });
      setOtpSent(true);
      setOtpVerified(false);
      setOtp('');
      setOtpError('');
      setResendTimer(30);
      setIsOtpModalOpen(true);
    } catch (err: any) {
      console.error(err);
      alert(err?.response?.data?.message || 'Failed to send OTP. Please try again.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleChange = (
    e:
      | React.ChangeEvent<HTMLInputElement>
      | React.ChangeEvent<HTMLSelectElement>
      | React.ChangeEvent<HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev: any) => ({
      ...prev,
      [name]: value,
    }));

    // Reset OTP when mobile-like field changes
    const isMobileField = name === 'mobile' || name === 'phone' || 
      fields.some((f: any) => f.name === name && (f.type === 'tel' || (f.inputMode === 'numeric' && f.maxLength === 10)));
    
    if (isMobileField) {
      if (otpVerified) setOtpVerified(false);
      setOtp('');
      setOtpSent(false);
    }
  };

  // Helper: get mobile phone from formData dynamically
  const getMobileFromForm = () => {
    const mobileField = fields.find((f: any) => f.name === 'mobile' || f.name === 'phone' || f.type === 'tel' || (f.inputMode === 'numeric' && f.maxLength === 10));
    const val = mobileField ? String(formData[mobileField.name] || '') : '';
    return val.replace(/\D/g, '');
  };

  // Helper: get mobile display value
  const getMobileDisplay = () => {
    const mobileField = fields.find((f: any) => f.name === 'mobile' || f.name === 'phone' || f.type === 'tel' || (f.inputMode === 'numeric' && f.maxLength === 10));
    return mobileField ? String(formData[mobileField.name] || '') : '';
  };

  const handleResendOtp = async () => {
    const phone = getMobileFromForm();
    if (!phone || phone.length < 10) {
      setOtpError('Invalid mobile number.');
      return;
    }

    setSendingOtp(true);
    setOtpError('');
    try {
      await api.post('/otp/send-otp', { mobile: phone });
      setOtpSent(true);
      setOtpVerified(false);
      setOtp('');
      setResendTimer(30);
      alert('OTP has been resent to your mobile number.');
    } catch (err: any) {
      console.error(err);
      setOtpError(err?.response?.data?.message || 'Failed to resend OTP.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyAndSubmit = async () => {
    const phone = getMobileFromForm();
    if (!phone || phone.length < 10) {
      setOtpError('Please enter a valid mobile number.');
      return;
    }
    if (!otp.trim() || otp.length !== 4) {
      setOtpError('Please enter a valid 4-digit OTP.');
      return;
    }

    setVerifyingOtp(true);
    setOtpError('');
    try {
      await api.post('/otp/verify-otp', { mobile: phone, otp: otp.trim() });
      setOtpVerified(true);
      setIsOtpModalOpen(false);

      setLoading(true);
      try {
        const leadRes = await submitLeadData();
        const createdLeadId = leadRes?.leadId || '';
        if (createdLeadId) {
          sessionStorage.setItem('lastLeadId', createdLeadId);
        }
        setFormData({});
        setOtp('');
        setOtpVerified(false);
        setOtpSent(false);

        // Redirect to thank-you page with leadId
        const isPreview = slug === 'preview' || location.pathname.includes('/preview');
        const resolvedSlug = isPreview 
          ? (page?.slug && page.slug !== 'preview' ? page.slug : 'mahindralogistic') 
          : (slug || page?.slug || 'mahindralogistic');
        const queryParams = new URLSearchParams(location.search);
        if (createdLeadId) {
          queryParams.set('leadId', createdLeadId);
        }
        const queryString = queryParams.toString();
        navigate(`/${resolvedSlug}/thank-you${queryString ? `?${queryString}` : ''}`);
      } catch (err: any) {
        console.error(err);
        alert(err?.response?.data?.message || err?.message || 'Error sending inquiry');
      } finally {
        setLoading(false);
      }
    } catch (err: any) {
      console.error(err);
      setOtpVerified(false);
      setOtpError(err?.response?.data?.message || 'Invalid OTP. Please check and try again.');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const isDesktopView = view === 'desktop';
  const isTabletView = view === 'tablet';
  const isMobileView = view === 'mobile';
  const hasTitle = Boolean((content.title1 && content.title1.trim()) || (content.title2 && content.title2.trim()) || (content.title3 && content.title3.trim()));

  useEffect(() => {
    const updateCompactMode = () => {
      const zoomRatio = window.devicePixelRatio || 1;
      const compact =
        view === 'desktop' &&
        (zoomRatio >= 1.25 || window.innerWidth <= 1440 || window.innerHeight <= 860);
      setIsCompactDesktop(compact);
    };

    updateCompactMode();
    window.addEventListener('resize', updateCompactMode);
    return () => window.removeEventListener('resize', updateCompactMode);
  }, [view]);

  const renderTitle = () => {
    const getStyle = (key: string) => ({
      color: (content as any)[`${key}Color`],
      backgroundColor: (content as any)[`${key}BgColor`],
      borderColor: (content as any)[`${key}BorderColor`],
      borderWidth: (content as any)[`${key}BorderColor`] ? '1px' : undefined,
      padding: (content as any)[`${key}BgColor`] ? '2px 8px' : undefined,
      borderRadius: (content as any)[`${key}BgColor`] ? '4px' : undefined,
      textShadow: '0 2px 4px rgba(0,0,0,0.6)'
    });

    return (
      <div className="flex flex-col w-full">
        {(isMobileView || isTabletView) ? (
          <div className="flex flex-col items-start text-left">
            {content.title1?.trim() && <span className="block whitespace-nowrap" style={getStyle('title1')}>{content.title1}</span>}
            {content.title2?.trim() && (
              <span className="block mt-0.5" style={getStyle('title2')}>
                {content.title2}
              </span>
            )}
            {content.title3?.trim() && (
              <span className={cn("block mt-0.5", !(content as any).title3Color && "text-mahindra-red")} style={getStyle('title3')}>
                {content.title3}
              </span>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-start text-left">
            <div className="lg:hidden flex flex-col items-start text-left">
              {content.title1?.trim() && <span className="block whitespace-nowrap" style={getStyle('title1')}>{content.title1}</span>}
              {content.title2?.trim() && <span className="block mt-0.5" style={getStyle('title2')}>{content.title2}</span>}
              {content.title3?.trim() && (
                <span className={cn("block mt-0.5", !(content as any).title3Color && "text-mahindra-red")} style={getStyle('title3')}>
                  {content.title3}
                </span>
              )}
            </div>
            <div className="hidden lg:flex flex-col items-start text-left">
              {content.title1?.trim() && <span className="block whitespace-nowrap" style={getStyle('title1')}>{content.title1}</span>}
              {content.title2?.trim() && <span className="block" style={getStyle('title2')}>{content.title2}</span>}
              {content.title3?.trim() && (
                <span className={cn("block", !(content as any).title3Color && "text-mahindra-red")} style={getStyle('title3')}>
                  {content.title3}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  const bgImg = resolveMediaUrl(
    content.backgroundImage || '/assets/images/woman-working-laptop-street-cafe-wearing-stylish-smart-clothes-jacket-glasses 2.png'
  );

  return (
    <div className="flex flex-col w-full relative">
      <section
        className={cn(
          'relative flex transition-all duration-500 bg-no-repeat w-full bg-cover',
          isDesktopView ? 'min-h-[82vh] xl:min-h-[85vh] py-8 lg:py-10 bg-center items-center' : 'h-[65vh] bg-top items-center'
        )}
        style={{
          backgroundImage: `url("${bgImg}")`,
          backgroundColor: styles.backgroundColor || '#000000',
        }}
      >
        {/* Soft gradient overlay for text readability */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-black/25 to-transparent z-0 pointer-events-none" />
        <div
          className={cn(
            'container mx-auto px-4 lg:px-6 relative z-10 w-full',
            isDesktopView ? 'pb-0' : 'pb-0'
          )}
        >
          <div
            className={cn(
              'grid items-center',
              isDesktopView ? 'grid-cols-1 lg:grid-cols-[1.2fr,480px] gap-8 lg:gap-12' : 'grid-cols-1 gap-8'
            )}
          >
            {/* Left Content */}
            <div
              className={cn(
                'text-white flex flex-col items-start text-left',
                'space-y-5 -translate-y-[110px] translate-x-9',
                'lg:-translate-y-24 lg:translate-x-0',
                'lg:pl-0 lg:-translate-y-28',
                '2xl:-translate-y-36',
                isDesktopView ? 'pl-4 lg:pl-6' : ''
              )}
            >
              {hasTitle && (
                <h1
                  className={cn(
                    'font-bold tracking-tight max-w-[680px]',
                    isDesktopView ? 'text-[28px] lg:text-[38px] lg:text-[58px] 2xl:text-[64px] leading-[1.05]' : 'text-[32px] leading-[1.1]'
                  )}
                >
                  {renderTitle()}
                </h1>
              )}

              {content.subtitle?.trim() && (
                <p
                  className={cn(
                    'font-normal text-left leading-relaxed',
                    isDesktopView ? 'text-[15px] lg:text-[20px] lg:max-w-[560px]' : 'text-[14px] max-w-[320px]',
                    !(content as any).subtitleColor && 'text-white/90'
                  )}
                  style={{
                    color: (content as any).subtitleColor,
                    backgroundColor: (content as any).subtitleBgColor,
                    padding: (content as any).subtitleBgColor ? '4px 12px' : undefined,
                    borderRadius: (content as any).subtitleBgColor ? '6px' : undefined,
                  }}
                >
                  {content.subtitle}
                </p>
              )}
            </div>

            {/* Desktop Form */}
            <div
              className={cn(
                'w-full ml-auto',
                isCompactDesktop ? 'max-w-[560px]' : 'max-w-[600px]',
                isCenteredView
                  ? 'hidden'
                  : 'hidden lg:block'
              )}
            >
              <div
                data-hero-form-target="true"
                className={cn(
                  "backdrop-blur-[0px] bg-[#8C8C8C]/20 border border-white/10 rounded-[22px] shadow-2xl",
                  isCompactDesktop ? "px-5 lg:px-6 pt-5 pb-5" : "px-6 lg:px-8 pt-6 pb-6"
                )}
              >
                {content.formTitle?.trim() && (
                  <h2 
                    className={cn(
                      isCompactDesktop ? "text-[24px] font-bold mb-4 text-left tracking-tight" : "text-[28px] font-bold mb-6 text-left tracking-tight",
                      !content.formTitleColor && "text-white"
                    )}
                    style={{
                      color: content.formTitleColor,
                      backgroundColor: content.formTitleBgColor,
                      padding: content.formTitleBgColor ? '4px 12px' : undefined,
                      borderRadius: content.formTitleBgColor ? '8px' : undefined,
                    }}
                  >
                    {content.formTitle}
                  </h2>
                )}

                <Form
                  fields={fields}
                  formData={formData}
                  handleChange={handleChange}
                  handleSubmit={handleSubmit}
                  loading={loading}
                  sendingOtp={sendingOtp}
                  isCenteredView={false}
                  isCompactDesktop={isCompactDesktop}
                  content={content}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Mobile / Tablet Form */}
      <section
        className={cn(
          'bg-[#F3F8FF] w-full py-12 px-6 lg:hidden'
        )}
      >
        <div className="max-w-[600px] mx-auto bg-[#F3F8FF] rounded-[30px]">
          {content.formTitle?.trim() && (
            <h2 
              className={cn(
                "text-2xl font-bold mb-8 text-center tracking-tight",
                !content.formTitleColor && "text-gray-900"
              )}
              style={{
                color: content.formTitleColor,
                backgroundColor: content.formTitleBgColor,
                padding: content.formTitleBgColor ? '4px 12px' : undefined,
                borderRadius: content.formTitleBgColor ? '8px' : undefined,
              }}
            >
              {content.formTitle}
            </h2>
          )}

          <div data-hero-form-target="true">
            <Form
              fields={fields}
              formData={formData}
              handleChange={handleChange}
              handleSubmit={handleSubmit}
              loading={loading}
              sendingOtp={sendingOtp}
              isCenteredView={true}
              isCompactDesktop={false}
              content={content}
            />
          </div>
        </div>
      </section>

      {/* OTP Popup Modal */}
      {isOtpModalOpen && (
        <div className="fixed inset-0 z-[999] flex items-center justify-center p-4">
          {/* Backdrop */}
          <div className="absolute inset-0 bg-[#0c0f1d]/75 backdrop-blur-md" onClick={() => setIsOtpModalOpen(false)}></div>
          
          {/* Modal Container */}
          <div className="bg-[#181D31]/95 border border-white/10 rounded-[28px] w-full max-w-md p-8 shadow-2xl relative text-white animate-in fade-in zoom-in duration-200">
            <h3 className="text-2xl font-bold mb-2 tracking-tight text-white">Verify Your Mobile</h3>
            <p className="text-gray-300 text-sm mb-6 leading-relaxed">
              We've sent a 4-digit OTP code to <span className="font-semibold text-white">+91 {getMobileDisplay()}</span> via SMS.
            </p>

            <div className="space-y-4">
              <div className="space-y-2 text-left">
                <label className="text-[11px] font-extrabold uppercase tracking-tight text-white/60 ml-1">
                  4-Digit OTP *
                </label>
                <input
                  type="text"
                  value={otp}
                  onChange={(e) => {
                    setOtp(e.target.value.replace(/\D/g, '').slice(0, 4));
                    setOtpError('');
                  }}
                  placeholder="Enter OTP"
                  className="w-full rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-mahindra-red outline-none border border-white/10 bg-white/5 text-white placeholder-white/35 shadow-sm text-center tracking-[0.25em] font-mono text-lg font-bold"
                  required
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && otp.length === 4 && !verifyingOtp) {
                      handleVerifyAndSubmit();
                    }
                  }}
                />
                {otpError && (
                  <p className="text-red-400 text-xs font-semibold mt-1 ml-1">
                    {otpError}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleVerifyAndSubmit}
                  disabled={verifyingOtp || otp.length !== 4}
                  className="w-full h-12 rounded-xl font-bold text-base transition-all bg-[#E31837] hover:bg-red-700 text-white shadow-xl flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {verifyingOtp ? (
                    <>
                      <img src="/mahindra-loader-new.gif" alt="" className="w-5 h-5" />
                      Verifying OTP...
                    </>
                  ) : 'Verify & Submit'}
                </button>

                <div className="flex items-center justify-between text-xs font-medium text-white/60 px-1 mt-1">
                  <span>Didn't receive code?</span>
                  {resendTimer > 0 ? (
                    <span>Resend in <strong className="text-white">{resendTimer}s</strong></span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResendOtp}
                      disabled={sendingOtp}
                      className="text-mahindra-red hover:underline font-bold"
                    >
                      {sendingOtp ? 'Sending...' : 'Resend OTP'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsOtpModalOpen(false)}
              className="absolute top-4 right-4 text-white/40 hover:text-white text-2xl font-bold leading-none p-1"
            >
              &times;
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

// Reusable Form Component with Grid Layout
const Form = ({
  fields,
  formData,
  handleChange,
  handleSubmit,
  loading,
  sendingOtp,
  isCenteredView,
  isCompactDesktop,
  content,
}: any) => (
  <form
    className={cn(
      isCenteredView ? 'space-y-6' : isCompactDesktop ? 'space-y-3' : 'space-y-4'
    )}
    onSubmit={handleSubmit}
  >
    <div className={cn(
      "grid gap-x-4 grid-cols-1 gap-y-4",
      !isCenteredView && "lg:grid-cols-2 lg:gap-y-2.5"
    )}>
      {fields.map((field: any, idx: number) => {
        const isFullWidth = field.name === '00N4x00000bbbEM' || field.type === 'textarea';
        return (
          <div
            key={idx}
            className={cn(
              "space-y-1.5 text-left relative",
              isFullWidth && "lg:col-span-2",
              field.type === 'hidden' && "hidden"
            )}
          >
            <label
              className={cn(
                isCompactDesktop ? 'text-[11px] font-extrabold uppercase tracking-tight ml-1' : 'text-[12px] font-extrabold uppercase tracking-tight ml-1',
                !field.labelColor && (isCenteredView ? 'text-gray-900' : 'text-white')
              )}
              style={{
                color: field.labelColor,
                backgroundColor: field.labelBgColor,
                padding: field.labelBgColor ? '2px 8px' : undefined,
                borderRadius: field.labelBgColor ? '4px' : undefined,
                border: field.labelBorderColor ? `1px solid ${field.labelBorderColor}` : undefined
              }}
            >
              {field.label}
            </label>

            <div className="relative group">
              {field.prefix && (
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 text-sm font-medium border-r border-gray-200 pr-3">
                  {field.prefix}
                </span>
              )}

              {field.type === 'select' ? (
                <div className="relative">
                  <select
                    name={field.name}
                    value={formData[field.name] || ''}
                    onChange={handleChange}
                    className={cn(
                      isCompactDesktop
                        ? "w-full rounded-xl px-4 py-2.5 text-[13px] focus:ring-2 focus:ring-mahindra-red outline-none border shadow-sm appearance-none"
                        : "w-full rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-mahindra-red outline-none border shadow-sm appearance-none",
                      !field.inputBgColor && "bg-white",
                      !field.inputColor && "text-gray-900",
                      !field.inputBorderColor && "border-gray-200"
                    )}
                    style={{
                      color: field.inputColor || field.placeholderColor,
                      backgroundColor: field.inputBgColor || field.placeholderBgColor,
                      borderColor: field.inputBorderColor || field.placeholderBorderColor,
                    }}
                    required={field.required}
                  >
                    <option value="" disabled>
                      {field.placeholder}
                    </option>

                    {field.options?.map(
                      (opt: string, oIdx: number) => (
                        <option
                          key={oIdx}
                          value={opt}
                        >
                          {opt}
                        </option>
                      )
                    )}
                  </select>

                  <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none">
                    <svg
                      className="w-4 h-4 text-gray-400"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 9l-7 7-7-7"
                      />
                    </svg>
                  </div>
                </div>
              ) : field.type === 'textarea' ? (
                <div className="w-full">
                  <textarea
                    name={field.name}
                    value={formData[field.name] || ''}
                    onChange={handleChange}
                    placeholder={field.placeholder}
                    maxLength={field.maxLength}
                    className={cn(
                      isCompactDesktop
                        ? "w-full rounded-xl px-4 py-2.5 text-[13px] focus:ring-2 focus:ring-mahindra-red outline-none border min-h-[56px] shadow-sm resize-none"
                        : "w-full rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-mahindra-red outline-none border min-h-[72px] shadow-sm resize-none",
                      !field.inputBgColor && "bg-white",
                      !field.inputColor && "text-gray-900",
                      !field.inputBorderColor && "border-gray-200"
                    )}
                    style={{
                      color: field.inputColor || field.placeholderColor,
                      backgroundColor: field.inputBgColor || field.placeholderBgColor,
                      borderColor: field.inputBorderColor || field.placeholderBorderColor,
                    }}
                    required={field.required}
                  />
                </div>
              ) : (
                <input
                  name={field.name}
                  value={formData[field.name] || ''}
                  onChange={handleChange}
                  onInput={(e: React.FormEvent<HTMLInputElement>) => {
                    const target = e.currentTarget;
                    if (field.name === 'first_name' || field.name === 'last_name' || field.name === 'company' || field.name === 'city') {
                      target.value = target.value.replace(/[^A-Za-z ]/g, '');
                    } else if (field.pattern === '[0-9]*') {
                      target.value = target.value.replace(/\D/g, '');
                    } else if (field.name === '00N4x00000bbbEM') {
                      target.value = target.value.replace(/[^A-Za-z0-9 ,.\-\/()&:;'"!]/g, '');
                    }
                    if (field.maxLength) {
                      target.value = target.value.slice(0, field.maxLength);
                    }
                  }}
                  type={field.type}
                  placeholder={field.placeholder}
                  maxLength={field.maxLength}
                  pattern={field.pattern}
                  inputMode={field.inputMode as any}
                  className={cn(
                    isCompactDesktop
                      ? 'w-full rounded-xl px-4 py-2.5 text-[13px] focus:ring-2 focus:ring-mahindra-red outline-none border shadow-sm'
                      : 'w-full rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-mahindra-red outline-none border shadow-sm',
                    field.prefix && 'pl-16',
                    !field.inputBgColor && "bg-white",
                    !field.inputColor && "text-gray-900",
                    !field.inputBorderColor && "border-gray-200"
                  )}
                  style={{
                    color: field.inputColor || field.placeholderColor,
                    backgroundColor: field.inputBgColor || field.placeholderBgColor,
                    borderColor: field.inputBorderColor || field.placeholderBorderColor,
                  }}
                  required={field.required}
                />
              )}
            </div>
          </div>
        );
      })}
    </div>

    {/* Checkbox */}
    <div className="flex items-center gap-3 pt-1">
      <input
        type="checkbox"
        id="terms"
        required
        className="rounded border-gray-300 text-mahindra-red focus:ring-mahindra-red w-5 h-5 cursor-pointer"
      />

      <label
        htmlFor="terms"
        className={cn(
          isCompactDesktop ? 'text-[12px] font-medium cursor-pointer' : 'text-[13px] font-medium cursor-pointer',
          isCenteredView
            ? 'text-gray-700'
            : 'text-white'
        )}
      >
        I agree to the Terms & Conditions and Privacy Policy and authorize Mahindra Logistics Ltd. to contact me regarding my enquiry via phone calls, SMS, WhatsApp & email.
      </label>
    </div>

    {/* Submit Button */}
    <button
      type="submit"
      disabled={loading}
      className={cn(
        isCompactDesktop
          ? "w-full h-10 rounded-xl font-bold text-sm transition-all shadow-xl flex items-center justify-center gap-2"
          : "w-full h-12 rounded-xl font-bold text-base transition-all shadow-xl flex items-center justify-center gap-2",
        !(content as any).submitButtonTextBgColor && "bg-[#E31837] hover:bg-red-700",
        !(content as any).submitButtonTextColor && "text-white"
      )}
      style={{
        color: (content as any).submitButtonTextColor,
        backgroundColor: (content as any).submitButtonTextBgColor,
        borderColor: (content as any).submitButtonTextBorderColor,
        borderWidth: (content as any).submitButtonTextBorderColor ? '2px' : undefined,
      }}
    >
      {loading ? 'Processing...' : (sendingOtp ? 'Sending OTP...' : (content.submitButtonText || 'Submit Inquiry'))}
    </button>
  </form>
);

export default Hero;
