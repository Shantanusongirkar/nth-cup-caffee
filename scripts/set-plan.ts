import { getPrisma } from '../lib/prisma';

const prisma = getPrisma();

async function main() {
  const [slug, plan] = process.argv.slice(2);
  if (!slug || (plan !== 'BASIC' && plan !== 'PREMIUM')) {
    throw new Error('Usage: set-plan.ts <cafe-slug> <BASIC|PREMIUM>');
  }
  await prisma.cafe.update({ where: { slug }, data: { planTier: plan } });
  console.log(`${slug} is now ${plan}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());