import { anonymizeFisseMessages } from '../../services/fisseLearning';

describe('anonymizeFisseMessages', () => {
  it('removes common contact, identity, and address details before review', () => {
    const messages = anonymizeFisseMessages([
      {
        role: 'user',
        content:
          'My name is Ada Smith. Email ada@example.com or call 08012345678. My address is 12 Example Street, Lagos.',
        createdAt: new Date(),
      },
    ]);

    expect(messages).toHaveLength(1);
    expect(messages[0].content).not.toContain('Ada Smith');
    expect(messages[0].content).not.toContain('ada@example.com');
    expect(messages[0].content).not.toContain('08012345678');
    expect(messages[0].content).not.toContain('12 Example Street');
    expect(messages[0].content).toContain('[name removed]');
    expect(messages[0].content).toContain('[email removed]');
    expect(messages[0].content).toContain('[phone or ID removed]');
    expect(messages[0].content).toContain('[address removed]');
  });
});
