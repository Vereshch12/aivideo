interface TestMessageProps {
  message: string;
}

export function TestMessage({ message }: TestMessageProps) {
  return (
    <div 
      className="fixed bottom-0 left-0 right-0 md:left-64 z-20 pb-20 md:pb-4"
      style={{
        paddingBottom: 'calc(20px + env(safe-area-inset-bottom, 0px))',
      }}
    >
      <div className="max-w-2xl mx-auto px-4">
        <p className="text-center text-red-500 text-sm font-medium">
          {message}
        </p>
      </div>
    </div>
  );
}
