import React, { useEffect, useRef } from 'react';
import { Animated, Text, View, StyleSheet } from 'react-native';

function RollingChar({ char, style }) {
  const anim = useRef(new Animated.Value(0)).current;
  const prevChar = useRef(char);

  useEffect(() => {
    if (prevChar.current !== char) {
      prevChar.current = char;
      anim.setValue(-10);
      Animated.spring(anim, {
        toValue: 0,
        tension: 140,
        friction: 14,
        useNativeDriver: true,
      }).start();
    }
  }, [char, anim]);

  return (
    <Animated.Text style={[style, { transform: [{ translateY: anim }] }]}>
      {char}
    </Animated.Text>
  );
}

/**
 * Animates only the changed digits of a formatted price/amount string
 * (e.g. "₹1,691") while keeping currency symbols and separators steady.
 */
export default function NumberRoll({ value, style, containerStyle }) {
  const str = String(value ?? '');
  return (
    <View style={[styles.row, containerStyle]}>
      {str.split('').map((ch, idx) =>
        /\d/.test(ch) ? (
          <RollingChar key={`d-${idx}`} char={ch} style={style} />
        ) : (
          <Text key={`s-${idx}`} style={style}>
            {ch}
          </Text>
        )
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
});
