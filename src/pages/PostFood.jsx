import { useState, useEffect } from 'react';
import { supabase } from '../supabase';
import { useNavigate } from 'react-router-dom';
import { Camera, MapPin, Sparkles, X, Mic, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';
import Message from '../components/Message';
import { findBestShelter } from '../utils/smartMatching';
import { analyzeFoodDescription, verifyFoodImage, parseVoiceDonation } from '../utils/aiService';

export default function PostFood() {
  const [foodType, setFoodType] = useState('');
  const [quantity, setQuantity] = useState('');
  const [cookingTime, setCookingTime] = useState('0'); // Hours ago
  const [image, setImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [visionResult, setVisionResult] = useState(null);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [position, setPosition] = useState({ lat: null, lng: null });
  const navigate = useNavigate();

  useEffect(() => {
    fetchProfileLocation();
  }, []);

  const fetchProfileLocation = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data } = await supabase.from('users').select('latitude, longitude').eq('id', user.id).single();
      if (data) setPosition({ lat: data.latitude, lng: data.longitude });
    }
  };

  const handleImageChange = async (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 7 * 1024 * 1024) {
        setMessage({ type: 'error', text: 'Image size should be less than 7MB' });
        return;
      }
      setImage(file);
      const reader = new FileReader();
      reader.onloadend = async () => {
        setImagePreview(reader.result);
        // AI Image Verification with Timeout
        setLoading(true);
        try {
          const timeout = setTimeout(() => {
            if (!visionResult) {
              setLoading(false);
              setMessage({ type: 'error', text: 'AI Verification timed out. Please check your connection and try again.' });
            }
          }, 15000); // 15s timeout

          const result = await verifyFoodImage(reader.result);
          clearTimeout(timeout);
          
          if (!result) throw new Error("AI failed to analyze image.");
          setVisionResult(result);
        } catch (err) {
          setMessage({ type: 'error', text: 'Image verification failed. Please re-upload or try a different photo.' });
          setImage(null);
          setImagePreview(null);
        }
        setLoading(false);
      };
      reader.readAsDataURL(file);
    }
  };

  const startListening = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setMessage({ type: 'error', text: 'Voice recognition not supported in this browser.' });
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'ta-IN'; // Set to Tamil (handles Tamil + English mix well)
    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    
    recognition.onresult = async (event) => {
      const transcript = event.results[0][0].transcript;
      setLoading(true);
      const parsed = await parseVoiceDonation(transcript);
      if (parsed) {
        if (parsed.foodType) setFoodType(parsed.foodType);
        if (parsed.quantity) setQuantity(parsed.quantity);
        if (parsed.cookedTime) setCookingTime(parsed.cookedTime.toString());
        setMessage({ type: 'success', text: 'AI parsed your voice correctly!' });
      }
      setLoading(false);
    };

    recognition.start();
  };

  const handleAIAnalysis = async () => {
    if (!foodType) return;
    setLoading(true);
    const result = await analyzeFoodDescription(foodType);
    if (result) setAiResult(result);
    setLoading(false);
  };

  const handlePost = async (e) => {
    e.preventDefault();
    
    if (image && !visionResult) {
      setMessage({ type: 'error', text: 'Please wait for AI Image Verification to complete.' });
      return;
    }

    if (image && visionResult && !visionResult.isFood) {
      setMessage({ type: 'error', text: 'AI detected that the image is NOT food. Please upload a valid photo.' });
      return;
    }

    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    
    // Image Upload
    let imageUrl = null;
    if (image) {
      const fileName = `${Date.now()}_${image.name}`;
      const { error: uploadError } = await supabase.storage.from('food-images').upload(`${user.id}/${fileName}`, image);
      if (!uploadError) {
        const { data: { publicUrl } } = supabase.storage.from('food-images').getPublicUrl(`${user.id}/${fileName}`);
        imageUrl = publicUrl;
      }
    }

    const { error } = await supabase.from('food_posts').insert([{
      donor_id: user.id,
      food_type: foodType,
      quantity,
      latitude: position.lat,
      longitude: position.lng,
      image_url: imageUrl,
      food_category: aiResult?.category,
      dietary_type: aiResult?.type,
      shelf_life_hours: Math.max(1, (aiResult?.shelfLifeHours || 12) - parseInt(cookingTime)),
      ai_reasoning: aiResult?.reasoning
    }]);

    setLoading(false);
    if (error) setMessage({ type: 'error', text: error.message });
    else {
      setMessage({ type: 'success', text: 'Food posted and verified by AI!' });
      setTimeout(() => navigate('/donor'), 2000);
    }
  };

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto' }}>
      <div className="glass-panel" style={{ padding: '2.5rem', position: 'relative' }}>
        <h2 style={{ marginBottom: '2rem', textAlign: 'center' }}>Share Surplus Food</h2>
        
        <form onSubmit={handlePost}>
          <div style={{ marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
              <label style={{ fontWeight: 700 }}>What are you donating?</label>
              <button type="button" onClick={startListening} className={`btn ${isListening ? 'pulse' : ''}`} style={{ background: isListening ? '#ef4444' : 'var(--bg-color)', color: isListening ? 'white' : 'var(--primary)', padding: '0.4rem', borderRadius: '50%' }}>
                <Mic size={18} />
              </button>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input type="text" placeholder="e.g. 3 Trays of Biryani" className="input-field" style={{ marginBottom: 0 }} value={foodType} onChange={e => setFoodType(e.target.value)} required />
              <button type="button" onClick={handleAIAnalysis} className="btn" style={{ background: 'var(--bg-color)', border: '2px solid var(--border)', color: 'var(--primary)' }}>
                {loading ? <Loader2 className="spin" size={20} /> : <Sparkles size={20} />}
              </button>
            </div>
          </div>

          {aiResult && (
            <div style={{ background: 'var(--bg-color)', padding: '1rem', borderRadius: '0.75rem', marginBottom: '1.5rem', border: '1px solid var(--primary)', position: 'relative' }}>
              <Sparkles style={{ position: 'absolute', top: '-10px', right: '10px', color: 'var(--primary)' }} size={20} />
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                <span style={{ fontWeight: 800, color: 'var(--primary)', fontSize: '0.75rem', textTransform: 'uppercase' }}>AI Prediction</span>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: aiResult.type === 'Non-Veg' ? '#ef4444' : '#10b981' }}>{aiResult.type}</span>
              </div>
              <p style={{ margin: 0, fontSize: '0.9rem' }}><b>Category:</b> {aiResult.category}</p>
              <div style={{ marginTop: '0.5rem', padding: '0.4rem', background: 'rgba(16, 185, 129, 0.1)', borderRadius: '0.5rem', border: '1px solid #10b981', display: 'inline-block' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#10b981' }}>
                   🕒 Predicted Safety Window: {Math.max(1, aiResult.shelfLifeHours - parseInt(cookingTime))} Hours Remaining
                </span>
              </div>
              <p style={{ margin: '0.5rem 0 0', fontSize: '0.8rem', fontStyle: 'italic', color: 'var(--text-muted)' }}>"{aiResult.reasoning}"</p>
            </div>
          )}

          <input type="text" placeholder="Quantity (e.g. For 50 people)" className="input-field" value={quantity} onChange={e => setQuantity(e.target.value)} required />

          <div style={{ marginBottom: '1.5rem' }}>
            <label style={{ display: 'block', marginBottom: '0.75rem', fontWeight: 700 }}>When was this cooked?</label>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {[0, 1, 2, 3, 4].map(h => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setCookingTime(h.toString())}
                  className="btn"
                  style={{ 
                    flex: 1, 
                    minWidth: '80px',
                    background: cookingTime === h.toString() ? 'var(--primary)' : 'var(--bg-color)',
                    color: cookingTime === h.toString() ? 'white' : 'var(--text-muted)',
                    border: '1px solid var(--border)',
                    fontSize: '0.75rem',
                    fontWeight: 700
                  }}
                >
                  {h === 0 ? 'Just Now' : `${h}h Ago`}
                </button>
              ))}
            </div>
          </div>

          <div style={{ marginBottom: '1.5rem' }}>
            <label style={{ display: 'block', marginBottom: '0.75rem', fontWeight: 700 }}>Upload Food Photo</label>
            <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'flex-start' }}>
              <label style={{ 
                width: '140px', height: '140px', border: '2px dashed var(--border)', borderRadius: '1rem', display: 'grid', placeItems: 'center', cursor: 'pointer', overflow: 'hidden', position: 'relative'
              }}>
                {imagePreview ? <img src={imagePreview} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Camera size={30} color="var(--text-muted)" />}
                <input type="file" hidden accept="image/*" onChange={handleImageChange} />
                
                {visionResult && (
                  <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, background: visionResult.isFresh ? '#10b981' : '#ef4444', color: 'white', fontSize: '0.6rem', padding: '0.25rem', textAlign: 'center', fontWeight: 800 }}>
                    {visionResult.isFresh ? 'AI VERIFIED FRESH' : 'AI QUALITY ALERT'}
                  </div>
                )}
              </label>

              {visionResult && (
                <div style={{ flex: 1, background: 'var(--bg-color)', padding: '1rem', borderRadius: '1rem', border: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                    {visionResult.isFresh ? <CheckCircle color="#10b981" size={18} /> : <AlertCircle color="#ef4444" size={18} />}
                    <span style={{ fontWeight: 800, fontSize: '0.8rem' }}>AI Vision Feedback</span>
                  </div>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>"{visionResult.aiFeedback}"</p>
                  <div style={{ marginTop: '0.5rem', fontSize: '0.75rem' }}>
                    <b>Estimated Servings:</b> {visionResult.estimatedServings} people
                  </div>
                </div>
              )}
            </div>
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%', padding: '1rem' }} disabled={loading || (image && !visionResult)}>
            {loading ? <Loader2 className="spin" style={{ margin: '0 auto' }} /> : (image && !visionResult ? 'Verifying Image...' : 'Post and Verify Donation')}
          </button>
        </form>
      </div>
      <Message type={message.type} text={message.text} onClear={() => setMessage({ type: '', text: '' })} />
      
      <style>{`
        .pulse { animation: pulse-red 1.5s infinite; }
        @keyframes pulse-red {
          0% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.7); }
          70% { transform: scale(1); box-shadow: 0 0 0 10px rgba(239, 68, 68, 0); }
          100% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }
        }
        .spin { animation: spin 1s linear infinite; }
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
