import React from "react";
import Box from "@mui/material/Box";

const ContentContainer: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  return (
    <Box
      sx={{
        flex: 1,
        height: "100%",
        overflowX: "hidden",
        overflowY: "auto",
        backgroundColor: "#0b0e14",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {children}
    </Box>
  );
};

export default ContentContainer;
