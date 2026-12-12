export default function Analytics() {
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: `
          // Privacy-friendly analytics placeholder
          console.log('Analytics initialized (cookieless)');
        `,
      }}
    />
  );
}
