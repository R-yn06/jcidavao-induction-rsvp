export default function Logo({ height = 40 }: { height?: number }) {
  return <img src="/brand/logo-light.png" alt="JCI Davao" style={{ height, width: 'auto' }} />;
}
